import crypto from 'node:crypto';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  MAX_EXTRACTED_CHARS_PER_FILE,
  type ChatAttachmentMeta,
  type ValidatedAttachmentFile,
} from '../../validators/attachmentValidator.ts';

export interface ProcessedAttachment {
  meta: ChatAttachmentMeta;
  extractedText?: string;
  imageBase64?: string;
  approxBytes: number;
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncateText(text: string): { content: string; truncated: boolean } {
  if (text.length <= MAX_EXTRACTED_CHARS_PER_FILE) {
    return { content: text, truncated: false };
  }
  return {
    content: `${text.slice(0, MAX_EXTRACTED_CHARS_PER_FILE)}\n\n[Note: Content truncated after ${MAX_EXTRACTED_CHARS_PER_FILE.toLocaleString()} characters for safe processing.]`,
    truncated: true,
  };
}

function generateAttachmentId(): string {
  return `att_${crypto.randomBytes(6).toString('hex')}`;
}

export async function processAttachmentFile(
  file: ValidatedAttachmentFile,
): Promise<ProcessedAttachment> {
  const id = generateAttachmentId();

  if (file.kind === 'image') {
    const base64 = file.buffer.toString('base64');
    return {
      meta: {
        id,
        name: file.safeName,
        extension: file.extension,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        kind: 'image',
      },
      imageBase64: base64,
      approxBytes: base64.length,
    };
  }

  if (file.extension === '.pdf') {
    try {
      const result = await extractText(new Uint8Array(file.buffer), { mergePages: false });
      const pages = Array.isArray(result.text)
        ? result.text
        : typeof result.text === 'string'
          ? [result.text]
          : [];

      const pageBlocks: string[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        const cleaned = normalizeExtractedText(pages[i] ?? '');
        if (cleaned) {
          pageBlocks.push(`[Page ${i + 1}]\n${cleaned}`);
        }
      }

      if (pageBlocks.length === 0) {
        throw new AppError(
          `No selectable text could be found in "${file.safeName}". If this is a scanned or image-only PDF, upload a page screenshot (PNG/JPG/WebP) or use the Notice Scanner.`,
          400,
          'PDF_NO_TEXT',
        );
      }

      const combined = pageBlocks.join('\n\n');
      const { content, truncated } = truncateText(combined);

      return {
        meta: {
          id,
          name: file.safeName,
          extension: file.extension,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          kind: 'document',
          pageCount: pages.length,
          charCount: combined.length,
          truncated,
        },
        extractedText: content,
        approxBytes: Buffer.byteLength(content, 'utf8'),
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        `Could not read "${file.safeName}". Make sure the PDF is not corrupted or password-protected.`,
        400,
        'PDF_EXTRACTION_FAILED',
      );
    }
  }

  if (file.extension === '.docx') {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const cleaned = normalizeExtractedText(result.value ?? '');
      if (!cleaned) {
        throw new AppError(
          `No readable text could be extracted from "${file.safeName}".`,
          400,
          'EMPTY_TEXT',
        );
      }
      const { content, truncated } = truncateText(cleaned);
      return {
        meta: {
          id,
          name: file.safeName,
          extension: file.extension,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          kind: 'document',
          charCount: cleaned.length,
          truncated,
        },
        extractedText: content,
        approxBytes: Buffer.byteLength(content, 'utf8'),
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        `Could not read "${file.safeName}". Ensure it is a valid, unencrypted DOCX file.`,
        400,
        'DOCX_EXTRACTION_FAILED',
      );
    }
  }

  // .txt or .md
  const cleaned = normalizeExtractedText(file.buffer.toString('utf8'));
  if (!cleaned) {
    throw new AppError(`"${file.safeName}" contains no readable text.`, 400, 'EMPTY_TEXT');
  }
  const { content, truncated } = truncateText(cleaned);

  return {
    meta: {
      id,
      name: file.safeName,
      extension: file.extension,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      kind: 'document',
      charCount: cleaned.length,
      truncated,
    },
    extractedText: content,
    approxBytes: Buffer.byteLength(content, 'utf8'),
  };
}
