import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { getServerConfig } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type AnswerMode,
  type CitationMetadata,
} from '../../models/types.ts';
import type { ChatAttachmentMeta } from '../../validators/attachmentValidator.ts';
import { clearConversationAttachments } from './attachmentContextStore.ts';

export type StorageMode = 'mongodb' | 'server_memory';

export interface StoredConversation {
  id: string;
  userId: string;
  title: string;
  lastInteractionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  answerMode?: AnswerMode;
  sources?: CitationMetadata[];
  attachments?: ChatAttachmentMeta[];
  createdAt: string;
}

interface MongoConversationDoc {
  _id: string;
  userId: string;
  title: string;
  lastInteractionId?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MongoMessageDoc {
  _id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  answerMode?: AnswerMode;
  sources?: CitationMetadata[];
  attachments?: ChatAttachmentMeta[];
  createdAt: Date;
}

const memoryConversations = new Map<string, MongoConversationDoc>();
const memoryMessages = new Map<string, MongoMessageDoc[]>();
let indexesEnsured = false;

async function getDbIfAvailable(): Promise<{ db: Db | null; mode: StorageMode }> {
  const db = await tryConnectToDatabase();
  if (!db) {
    return { db: null, mode: 'server_memory' };
  }
  if (!indexesEnsured) {
    try {
      await Promise.all([
        db.collection<MongoConversationDoc>(COLLECTIONS.conversations).createIndex({ userId: 1, updatedAt: -1 }),
        db.collection<MongoMessageDoc>(COLLECTIONS.messages).createIndex({ conversationId: 1, createdAt: 1 }),
      ]);
      indexesEnsured = true;
    } catch {
      return { db: null, mode: 'server_memory' };
    }
  }
  return { db, mode: 'mongodb' };
}

function toStoredConversation(doc: MongoConversationDoc): StoredConversation {
  return {
    id: doc._id,
    userId: doc.userId,
    title: doc.title,
    lastInteractionId: doc.lastInteractionId,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toStoredMessage(doc: MongoMessageDoc): StoredMessage {
  return {
    id: doc._id,
    conversationId: doc.conversationId,
    userId: doc.userId,
    role: doc.role,
    content: doc.content,
    answerMode: doc.answerMode,
    sources: doc.sources,
    attachments: doc.attachments,
    createdAt: doc.createdAt.toISOString(),
  };
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function deriveConversationTitle(firstMessage: string): string {
  const clean = firstMessage.trim().replace(/\s+/g, ' ');
  if (clean.length <= 48) {
    return clean;
  }
  return `${clean.slice(0, 48)}...`;
}

export async function listUserConversations(
  userId: string,
  searchQuery?: string,
): Promise<{ conversations: StoredConversation[]; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();
  const normalizedQuery = searchQuery?.trim().toLowerCase() ?? '';

  if (db) {
    const docs = await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .find({ userId })
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray();

    let results = docs.map(toStoredConversation);
    if (normalizedQuery) {
      const matchingIds = new Set<string>();
      for (const conv of results) {
        if (conv.title.toLowerCase().includes(normalizedQuery)) {
          matchingIds.add(conv.id);
        }
      }
      if (matchingIds.size < results.length) {
        const escaped = normalizedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const msgMatches = await db
          .collection<MongoMessageDoc>(COLLECTIONS.messages)
          .find({ userId, content: { $regex: escaped, $options: 'i' } }, { projection: { conversationId: 1 } })
          .limit(100)
          .toArray();
        for (const m of msgMatches) {
          matchingIds.add(m.conversationId);
        }
      }
      results = results.filter((c) => matchingIds.has(c.id));
    }
    return { conversations: results, storageMode: mode };
  }

  let docs = Array.from(memoryConversations.values())
    .filter((c) => c.userId === userId)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  if (normalizedQuery) {
    docs = docs.filter((conv) => {
      if (conv.title.toLowerCase().includes(normalizedQuery)) {
        return true;
      }
      const msgs = memoryMessages.get(conv._id) ?? [];
      return msgs.some((m) => m.content.toLowerCase().includes(normalizedQuery));
    });
  }

  return {
    conversations: docs.map(toStoredConversation),
    storageMode: mode,
  };
}

export async function getOwnedConversation(
  conversationId: string,
  userId: string,
): Promise<{
  conversation: StoredConversation;
  messages: StoredMessage[];
  storageMode: StorageMode;
}> {
  const { db, mode } = await getDbIfAvailable();

  if (db) {
    const conv = await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .findOne({ _id: conversationId });

    if (!conv) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    if (conv.userId !== userId) {
      throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
    }

    const msgs = await db
      .collection<MongoMessageDoc>(COLLECTIONS.messages)
      .find({ conversationId, userId })
      .sort({ createdAt: 1 })
      .toArray();

    return {
      conversation: toStoredConversation(conv),
      messages: msgs.map(toStoredMessage),
      storageMode: mode,
    };
  }

  const conv = memoryConversations.get(conversationId);
  if (!conv) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }
  if (conv.userId !== userId) {
    throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
  }

  const msgs = memoryMessages.get(conversationId) ?? [];
  return {
    conversation: toStoredConversation(conv),
    messages: msgs.map(toStoredMessage),
    storageMode: mode,
  };
}

export async function createUserConversation(
  userId: string,
  title: string,
): Promise<StoredConversation> {
  const { db } = await getDbIfAvailable();
  const now = new Date();
  const doc: MongoConversationDoc = {
    _id: generateId('conv'),
    userId,
    title,
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    await db.collection<MongoConversationDoc>(COLLECTIONS.conversations).insertOne(doc);
  } else {
    memoryConversations.set(doc._id, doc);
    memoryMessages.set(doc._id, []);
  }

  return toStoredConversation(doc);
}

export async function appendConversationMessage(params: {
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  answerMode?: AnswerMode;
  sources?: CitationMetadata[];
  attachments?: ChatAttachmentMeta[];
  lastInteractionId?: string;
}): Promise<StoredMessage> {
  const { db } = await getDbIfAvailable();
  const now = new Date();
  const msgDoc: MongoMessageDoc = {
    _id: generateId('msg'),
    conversationId: params.conversationId,
    userId: params.userId,
    role: params.role,
    content: params.content,
    answerMode: params.answerMode,
    sources: params.sources,
    attachments: params.attachments,
    createdAt: now,
  };

  if (db) {
    const conv = await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .findOne({ _id: params.conversationId });
    if (!conv) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    if (conv.userId !== params.userId) {
      throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
    }

    await db.collection<MongoMessageDoc>(COLLECTIONS.messages).insertOne(msgDoc);
    const updateSet: Partial<MongoConversationDoc> = { updatedAt: now };
    if (params.lastInteractionId) {
      updateSet.lastInteractionId = params.lastInteractionId;
    }
    await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .updateOne({ _id: params.conversationId, userId: params.userId }, { $set: updateSet });
  } else {
    const conv = memoryConversations.get(params.conversationId);
    if (!conv) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    if (conv.userId !== params.userId) {
      throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
    }

    const list = memoryMessages.get(params.conversationId) ?? [];
    list.push(msgDoc);
    memoryMessages.set(params.conversationId, list);
    conv.updatedAt = now;
    if (params.lastInteractionId) {
      conv.lastInteractionId = params.lastInteractionId;
    }
  }

  return toStoredMessage(msgDoc);
}

export async function renameUserConversation(
  conversationId: string,
  userId: string,
  title: string,
): Promise<StoredConversation> {
  const { db } = await getDbIfAvailable();
  const now = new Date();

  if (db) {
    const conv = await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .findOne({ _id: conversationId });
    if (!conv) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    if (conv.userId !== userId) {
      throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
    }

    await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .updateOne({ _id: conversationId, userId }, { $set: { title, updatedAt: now } });

    return toStoredConversation({ ...conv, title, updatedAt: now });
  }

  const conv = memoryConversations.get(conversationId);
  if (!conv) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }
  if (conv.userId !== userId) {
    throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
  }
  conv.title = title;
  conv.updatedAt = now;
  return toStoredConversation(conv);
}

export async function deleteUserConversation(
  conversationId: string,
  userId: string,
): Promise<void> {
  const { db } = await getDbIfAvailable();

  if (db) {
    const conv = await db
      .collection<MongoConversationDoc>(COLLECTIONS.conversations)
      .findOne({ _id: conversationId });
    if (!conv) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    if (conv.userId !== userId) {
      throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
    }

    await Promise.all([
      db.collection<MongoMessageDoc>(COLLECTIONS.messages).deleteMany({ conversationId, userId }),
      db.collection<MongoConversationDoc>(COLLECTIONS.conversations).deleteOne({ _id: conversationId, userId }),
    ]);
    clearConversationAttachments(conversationId, userId);
    return;
  }

  const conv = memoryConversations.get(conversationId);
  if (!conv) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }
  if (conv.userId !== userId) {
    throw new AppError('You do not have access to this conversation.', 403, 'FORBIDDEN');
  }
  memoryConversations.delete(conversationId);
  memoryMessages.delete(conversationId);
  clearConversationAttachments(conversationId, userId);
}
