import path from 'node:path';
import { AppError } from '../middleware/errorHandler.ts';

export const MAX_ATTACHMENTS_PER_MESSAGE = 3;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB per file
export const MAX_TOTAL_ATTACHMENTS_BYTES = 12 * 1024 * 1024; // 12 MB combined per message
export const MAX_IMAGE_CACHE_BYTES = 4 * 1024 * 1024; // 4 MB cap for in-memory image follow-ups
export const MAX_EXTRACTED_CHARS_PER_FILE = 30_000;
export const MAX_CONVERSATION_ATTACHMENT_CHARS = 60_000;

export type AttachmentExtension =
  | '.pdf'
  | '.docx'
  | '.txt'
  | '.md'
  | '.png'
  | '.jpg'
  | '.jpeg'
  | '.webp';

export type AttachmentKind = 'document' | 'image';

export interface ChatAttachmentMeta {
  id: string;
  name: string;
  extension: AttachmentExtension;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  pageCount?: number;
  charCount?: number;
  truncated?: boolean;
}

export interface ValidatedAttachmentFile {
  safeName: string;
  extension: AttachmentExtension;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  buffer: Buffer;
}

const ALLOWED_EXTENSIONS = new Set<string>([
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

const ALLOWED_MIME_TYPES = new Set<string>([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // Some browsers/OS send generic MIME for .docx/.md; magic bytes are verified strictly
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const CANONICAL_MIME: Record<AttachmentExtension, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function hasPdfSignature(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function hasZipSignature(buf: Buffer): boolean {
  if (buf.length < 4) {
    return false;
  }
  const b0 = buf[0];
  const b1 = buf[1];
  const b2 = buf[2];
  const b3 = buf[3];
  return (
    b0 === 0x50 &&
    b1 === 0x4b &&
    ((b2 === 0x03 && b3 === 0x04) || (b2 === 0x05 && b3 === 0x06) || (b2 === 0x07 && b3 === 0x08))
  );
}

function hasPngSignature(buf: Buffer): boolean {
  if (buf.length < 8) {
    return false;
  }
  return (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function hasJpegSignature(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function hasWebpSignature(buf: Buffer): boolean {
  if (buf.length < 12) {
    return false;
  }
  return (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

export function sanitizeAttachmentName(originalName: string, ext: AttachmentExtension): string {
  const base = path.basename(originalName || `attachment${ext}`);
  // Strip control characters, path separators, and untrusted angle brackets
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return cleaned || `attachment${ext}`;
}

export function validateAttachmentFiles(files: Express.Multer.File[]): ValidatedAttachmentFile[] {
  if (!files || files.length === 0) {
    return [];
  }

  if (files.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    throw new AppError(
      `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`,
      400,
      'TOO_MANY_FILES',
    );
  }

  let totalBytes = 0;
  const validated: ValidatedAttachmentFile[] = [];

  for (const file of files) {
    if (!file || file.size <= 0 || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new AppError(
        `One of the selected files ("${sanitizeAttachmentName(file?.originalname || 'file', '.txt')}") is empty.`,
        400,
        'EMPTY_FILE',
      );
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new AppError(
        `"${sanitizeAttachmentName(file.originalname || 'file', '.pdf')}" exceeds the 5 MB per-file limit.`,
        400,
        'FILE_TOO_LARGE',
      );
    }

    totalBytes += file.size;
    if (totalBytes > MAX_TOTAL_ATTACHMENTS_BYTES) {
      throw new AppError(
        'Combined attachment size exceeds the 12 MB limit per message.',
        400,
        'TOTAL_SIZE_EXCEEDED',
      );
    }

    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new AppError(
        `Unsupported file format ("${ext || 'unknown'}"). Allowed formats: PDF, DOCX, TXT, MD, PNG, JPG/JPEG, and WebP.`,
        400,
        'UNSUPPORTED_FILE_TYPE',
      );
    }

    const typedExt = ext as AttachmentExtension;
    const safeName = sanitizeAttachmentName(file.originalname || `attachment${typedExt}`, typedExt);
    const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();

    if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
      throw new AppError(
        `Unsupported MIME type for "${safeName}". Allowed formats: PDF, DOCX, TXT, MD, PNG, JPG/JPEG, and WebP.`,
        400,
        'UNSUPPORTED_MIME_TYPE',
      );
    }

    // Enforce actual binary content signature checks matching extension
    if (typedExt === '.pdf') {
      if (!hasPdfSignature(file.buffer)) {
        throw new AppError(
          `"${safeName}" does not contain a valid PDF header and may be corrupted or renamed.`,
          400,
          'INVALID_PDF_CONTENT',
        );
      }
    } else if (typedExt === '.docx') {
      if (!hasZipSignature(file.buffer)) {
        throw new AppError(
          `"${safeName}" does not appear to be a valid DOCX document.`,
          400,
          'INVALID_DOCX_CONTENT',
        );
      }
    } else if (typedExt === '.txt' || typedExt === '.md') {
      if (file.buffer.includes(0)) {
        throw new AppError(
          `"${safeName}" appears to contain binary data rather than plain text.`,
          400,
          'INVALID_TEXT_CONTENT',
        );
      }
      if (!file.buffer.toString('utf8').trim()) {
        throw new AppError(
          `"${safeName}" contains no readable text.`,
          400,
          'EMPTY_TEXT',
        );
      }
    } else if (typedExt === '.png') {
      if (!hasPngSignature(file.buffer)) {
        throw new AppError(
          `"${safeName}" does not have a valid PNG image signature.`,
          400,
          'INVALID_IMAGE_SIGNATURE',
        );
      }
    } else if (typedExt === '.jpg' || typedExt === '.jpeg') {
      if (!hasJpegSignature(file.buffer)) {
        throw new AppError(
          `"${safeName}" does not have a valid JPEG image signature.`,
          400,
          'INVALID_IMAGE_SIGNATURE',
        );
      }
    } else if (typedExt === '.webp') {
      if (!hasWebpSignature(file.buffer)) {
        throw new AppError(
          `"${safeName}" does not have a valid WebP image signature.`,
          400,
          'INVALID_IMAGE_SIGNATURE',
        );
      }
    }

    const kind: AttachmentKind =
      typedExt === '.png' || typedExt === '.jpg' || typedExt === '.jpeg' || typedExt === '.webp'
        ? 'image'
        : 'document';

    validated.push({
      safeName,
      extension: typedExt,
      mimeType: CANONICAL_MIME[typedExt],
      sizeBytes: file.size,
      kind,
      buffer: file.buffer,
    });
  }

  return validated;
}
