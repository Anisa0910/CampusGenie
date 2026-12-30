import {
  MAX_CONVERSATION_ATTACHMENT_CHARS,
  MAX_IMAGE_CACHE_BYTES,
  type ChatAttachmentMeta,
} from '../../validators/attachmentValidator.ts';
import type { ProcessedAttachment } from './attachmentExtractor.ts';

export interface CachedAttachment {
  meta: ChatAttachmentMeta;
  extractedText?: string;
  imageBase64?: string;
  approxBytes: number;
  addedAt: number;
}

interface ConversationAttachmentEntry {
  userId: string;
  items: CachedAttachment[];
  totalBytes: number;
  lastAccessedAt: number;
}

// Ephemeral in-memory cache ONLY — never persisted to disk or MongoDB.
const ATTACHMENT_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_TOTAL_CACHE_BYTES = 40 * 1024 * 1024; // 40 MB global ceiling
const MAX_ATTACHMENTS_PER_CONVERSATION = 8;

const store = new Map<string, ConversationAttachmentEntry>();
let globalCachedBytes = 0;

function pruneExpiredAndOverflow(now = Date.now()): void {
  for (const [convId, entry] of store.entries()) {
    if (now - entry.lastAccessedAt > ATTACHMENT_TTL_MS) {
      globalCachedBytes -= entry.totalBytes;
      store.delete(convId);
    }
  }

  if (globalCachedBytes <= MAX_TOTAL_CACHE_BYTES) {
    return;
  }

  const ordered = Array.from(store.entries()).sort(
    (a, b) => a[1].lastAccessedAt - b[1].lastAccessedAt,
  );
  for (const [convId, entry] of ordered) {
    if (globalCachedBytes <= MAX_TOTAL_CACHE_BYTES) {
      break;
    }
    globalCachedBytes -= entry.totalBytes;
    store.delete(convId);
  }
}

export function sanitizeUntrustedAttachmentText(raw: string): string {
  // Prevent untrusted file contents from breaking out of XML delimiter tags
  return raw.replace(/<\/?\s*untrusted_attachment\b[^>]*>/gi, '[redacted-tag]');
}

export function saveConversationAttachments(
  conversationId: string,
  userId: string,
  attachments: ProcessedAttachment[],
): void {
  if (attachments.length === 0) {
    return;
  }

  const now = Date.now();
  pruneExpiredAndOverflow(now);

  const existing = store.get(conversationId);
  // Strict owner isolation: never merge across different users
  const baseItems: CachedAttachment[] =
    existing && existing.userId === userId ? [...existing.items] : [];

  if (existing) {
    globalCachedBytes -= existing.totalBytes;
  }

  for (const att of attachments) {
    // Only keep image base64 in memory cache when under image cache limit
    const keepImage = att.meta.kind === 'image' && att.meta.sizeBytes <= MAX_IMAGE_CACHE_BYTES;
    const item: CachedAttachment = {
      meta: att.meta,
      extractedText: att.extractedText,
      imageBase64: keepImage ? att.imageBase64 : undefined,
      approxBytes: att.extractedText
        ? Buffer.byteLength(att.extractedText, 'utf8')
        : keepImage && att.imageBase64
          ? att.imageBase64.length
          : 0,
      addedAt: now,
    };
    baseItems.push(item);
  }

  // Keep most recent items and cap total extracted text chars per conversation
  const trimmedItems = baseItems.slice(-MAX_ATTACHMENTS_PER_CONVERSATION);
  let remainingChars = MAX_CONVERSATION_ATTACHMENT_CHARS;
  const boundedItems: CachedAttachment[] = [];

  for (let i = trimmedItems.length - 1; i >= 0; i -= 1) {
    const item = trimmedItems[i];
    if (item.extractedText) {
      if (remainingChars <= 0) {
        continue;
      }
      if (item.extractedText.length > remainingChars) {
        const sliced = item.extractedText.slice(0, remainingChars);
        boundedItems.unshift({
          ...item,
          extractedText: `${sliced}\n\n[Note: Earlier attachment text truncated to stay within conversation context budget.]`,
          approxBytes: Buffer.byteLength(sliced, 'utf8'),
        });
        remainingChars = 0;
      } else {
        remainingChars -= item.extractedText.length;
        boundedItems.unshift(item);
      }
    } else {
      boundedItems.unshift(item);
    }
  }

  const totalBytes = boundedItems.reduce((sum, item) => sum + item.approxBytes, 0);
  store.set(conversationId, {
    userId,
    items: boundedItems,
    totalBytes,
    lastAccessedAt: now,
  });
  globalCachedBytes += totalBytes;

  pruneExpiredAndOverflow(now);
}

export function getConversationAttachments(
  conversationId: string,
  userId: string,
): CachedAttachment[] {
  const now = Date.now();
  const entry = store.get(conversationId);
  if (!entry) {
    return [];
  }
  if (now - entry.lastAccessedAt > ATTACHMENT_TTL_MS) {
    globalCachedBytes -= entry.totalBytes;
    store.delete(conversationId);
    return [];
  }
  // Enforce owner isolation strictly on every read
  if (entry.userId !== userId) {
    return [];
  }
  entry.lastAccessedAt = now;
  return entry.items;
}

export function clearConversationAttachments(conversationId: string, userId: string): void {
  const entry = store.get(conversationId);
  if (!entry || entry.userId !== userId) {
    return;
  }
  globalCachedBytes -= entry.totalBytes;
  store.delete(conversationId);
}
