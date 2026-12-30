import path from 'node:path';
import { AppError } from '../middleware/errorHandler.ts';
import type { DocumentAccessScope, DocumentCategory } from '../models/types.ts';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
]);

const ALLOWED_CATEGORIES: ReadonlySet<DocumentCategory> = new Set([
  'Syllabus',
  'Handbook',
  'Circular',
  'Policy',
  'Academic Calendar',
]);

const ALLOWED_SCOPES: ReadonlySet<DocumentAccessScope> = new Set([
  'approved_campus',
  'admin_only',
]);

const SAFE_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

export function validateDocumentId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !SAFE_DOC_ID_REGEX.test(rawId.trim())) {
    throw new AppError('Invalid document ID format.', 400, 'INVALID_DOCUMENT_ID');
  }
  return rawId.trim();
}

export function validateDocumentMetadata(body: unknown): {
  title: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: 'BCA' | 'BBA' | 'MCA' | 'ALL';
  semesterNumber?: 1 | 2 | 3 | 4 | 5 | 6;
  subjectCode?: string;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid document metadata.', 400, 'INVALID_METADATA');
  }

  const record = body as Record<string, unknown>;
  const rawTitle = typeof record.title === 'string' ? record.title.trim().replace(/\s+/g, ' ') : '';
  if (rawTitle.length < 2 || rawTitle.length > 120) {
    throw new AppError(
      'Document title must be between 2 and 120 characters.',
      400,
      'INVALID_TITLE',
    );
  }

  const rawCategory = typeof record.category === 'string' ? record.category.trim() : '';
  if (!ALLOWED_CATEGORIES.has(rawCategory as DocumentCategory)) {
    throw new AppError('Invalid document category.', 400, 'INVALID_CATEGORY');
  }

  const rawScope =
    typeof record.accessScope === 'string' && record.accessScope.trim()
      ? record.accessScope.trim()
      : 'approved_campus';
  if (!ALLOWED_SCOPES.has(rawScope as DocumentAccessScope)) {
    throw new AppError('Invalid document access scope.', 400, 'INVALID_ACCESS_SCOPE');
  }

  let courseCode: 'BCA' | 'BBA' | 'MCA' | 'ALL' | undefined;
  if (typeof record.course === 'string') {
    const c = record.course.trim().toUpperCase();
    if (c === 'BCA' || c === 'BBA' || c === 'MCA' || c === 'ALL') {
      courseCode = c;
    }
  }

  let semesterNumber: 1 | 2 | 3 | 4 | 5 | 6 | undefined;
  if (typeof record.semester === 'number' || typeof record.semester === 'string') {
    const s = Number(record.semester);
    if (Number.isInteger(s) && s >= 1 && s <= 6) {
      semesterNumber = s as 1 | 2 | 3 | 4 | 5 | 6;
    }
  }

  const subjectCode =
    typeof record.subject === 'string' && record.subject.trim()
      ? record.subject.trim().slice(0, 80)
      : undefined;

  return {
    title: rawTitle,
    category: rawCategory as DocumentCategory,
    accessScope: rawScope as DocumentAccessScope,
    courseCode,
    semesterNumber,
    subjectCode,
  };
}

export function validateUploadedDocumentFile(file: Express.Multer.File | undefined): {
  safeFileName: string;
  extension: '.pdf' | '.docx' | '.txt' | '.md';
  mimeType: string;
} {
  if (!file) {
    throw new AppError('Please choose a PDF, DOCX, TXT, or MD file to upload.', 400, 'MISSING_FILE');
  }

  if (file.size <= 0) {
    throw new AppError('The uploaded file is empty.', 400, 'EMPTY_FILE');
  }

  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new AppError(
      'File exceeds the 5 MB upload limit. Upload a smaller document.',
      400,
      'FILE_TOO_LARGE',
    );
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Unsupported file type. Allowed formats: PDF (.pdf), Word (.docx), Plain Text (.txt), and Markdown (.md).',
      400,
      'UNSUPPORTED_FILE_TYPE',
    );
  }

  const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new AppError(
      'Unsupported file MIME type. Allowed formats: PDF, DOCX, TXT, and MD.',
      400,
      'UNSUPPORTED_MIME_TYPE',
    );
  }

  // Reject octet-stream unless the file extension is .docx or .pdf with valid magic bytes
  if (normalizedMime === 'application/octet-stream' && ext !== '.docx' && ext !== '.pdf') {
    throw new AppError(
      'Unsupported file MIME type. Allowed formats: PDF, DOCX, TXT, and MD.',
      400,
      'UNSUPPORTED_MIME_TYPE',
    );
  }

  // Inspect actual binary content / magic bytes
  if (ext === '.pdf') {
    const header = file.buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new AppError(
        'The uploaded .pdf file does not contain a valid PDF header.',
        400,
        'INVALID_PDF_CONTENT',
      );
    }
  } else if (ext === '.docx') {
    const isZipHeader =
      file.buffer.length >= 4 &&
      file.buffer[0] === 0x50 &&
      file.buffer[1] === 0x4b &&
      (file.buffer[2] === 0x03 || file.buffer[2] === 0x05 || file.buffer[2] === 0x07) &&
      (file.buffer[3] === 0x04 || file.buffer[3] === 0x06 || file.buffer[3] === 0x08);
    if (!isZipHeader) {
      throw new AppError(
        'The uploaded .docx file does not appear to be a valid Word document.',
        400,
        'INVALID_DOCX_CONTENT',
      );
    }
  } else {
    // Reject disguised binary files containing NUL bytes
    if (file.buffer.includes(0)) {
      throw new AppError(
        'The uploaded text file appears to contain binary data.',
        400,
        'INVALID_TEXT_CONTENT',
      );
    }
    const decoded = file.buffer.toString('utf8').trim();
    if (!decoded) {
      throw new AppError('The uploaded text file contains no readable text.', 400, 'EMPTY_TEXT');
    }
  }

  const baseName = path.basename(file.originalname || `document${ext}`);
  const safeFileName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);

  const mimeType =
    ext === '.pdf'
      ? 'application/pdf'
      : ext === '.docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : normalizedMime || 'text/plain';

  return {
    safeFileName: safeFileName || `document${ext}`,
    extension: ext as '.pdf' | '.docx' | '.txt' | '.md',
    mimeType,
  };
}
