import path from 'node:path';
import { AppError } from '../middleware/errorHandler.ts';
import type { ChatLanguage } from './chatValidator.ts';
import { sanitizePlainText } from './plannerValidator.ts';

export const MAX_NOTICE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export type NoticeImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_IMAGE_MIMES = new Set<string>(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

export interface NoticeDateItem {
  label: string;
  value: string;
  clarity: 'clear' | 'unclear';
}

export interface NoticeDetailItem {
  value: string;
  clarity: 'clear' | 'unclear';
}

export interface NoticeScanResult {
  isReadableNotice: boolean;
  language: ChatLanguage;
  headline: string;
  summary: string;
  extractedText: string;
  datesAndDeadlines: NoticeDateItem[];
  venues: NoticeDetailItem[];
  organizers: NoticeDetailItem[];
  requiredActions: string[];
  unclearDetails: string[];
  disclaimer: string;
}

export function validateNoticeLanguage(rawLang: unknown): ChatLanguage {
  if (rawLang === undefined || rawLang === null || rawLang === '') {
    return 'auto';
  }
  if (typeof rawLang !== 'string') {
    throw new AppError('Unsupported language.', 400, 'INVALID_LANGUAGE');
  }
  const normalized = rawLang.trim().toLowerCase();
  if (
    normalized === 'auto' ||
    normalized === 'en' ||
    normalized === 'hi' ||
    normalized === 'kn' ||
    normalized === 'ur'
  ) {
    return normalized;
  }
  throw new AppError('Unsupported language.', 400, 'INVALID_LANGUAGE');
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
  if (buf.length < 3) {
    return false;
  }
  return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function hasWebpSignature(buf: Buffer): boolean {
  if (buf.length < 12) {
    return false;
  }
  const riff = buf.subarray(0, 4).toString('ascii');
  const webp = buf.subarray(8, 12).toString('ascii');
  return riff === 'RIFF' && webp === 'WEBP';
}

export function validateUploadedNoticeImage(file: Express.Multer.File | undefined): {
  mimeType: NoticeImageMimeType;
  buffer: Buffer;
} {
  if (!file) {
    throw new AppError('Please upload a PNG, JPG, or WebP notice image.', 400, 'MISSING_IMAGE');
  }

  if (file.size <= 0 || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError('The uploaded image file is empty.', 400, 'EMPTY_IMAGE');
  }

  if (file.size > MAX_NOTICE_IMAGE_BYTES) {
    throw new AppError(
      'Notice image exceeds the 5 MB limit. Please upload a smaller image.',
      400,
      'FILE_TOO_LARGE',
    );
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Unsupported image format. Only PNG, JPG/JPEG, and WebP images are supported.',
      400,
      'UNSUPPORTED_IMAGE_TYPE',
    );
  }

  const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && !ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    throw new AppError(
      'Unsupported image MIME type. Only PNG, JPEG, and WebP images are allowed.',
      400,
      'UNSUPPORTED_IMAGE_MIME',
    );
  }

  if (ext === '.png') {
    if (!hasPngSignature(file.buffer)) {
      throw new AppError(
        'The uploaded .png file does not have a valid PNG image signature.',
        400,
        'INVALID_IMAGE_SIGNATURE',
      );
    }
    return { mimeType: 'image/png', buffer: file.buffer };
  }

  if (ext === '.jpg' || ext === '.jpeg') {
    if (!hasJpegSignature(file.buffer)) {
      throw new AppError(
        'The uploaded JPEG file does not have a valid JPEG image signature.',
        400,
        'INVALID_IMAGE_SIGNATURE',
      );
    }
    return { mimeType: 'image/jpeg', buffer: file.buffer };
  }

  if (!hasWebpSignature(file.buffer)) {
    throw new AppError(
      'The uploaded .webp file does not have a valid WebP image signature.',
      400,
      'INVALID_IMAGE_SIGNATURE',
    );
  }
  return { mimeType: 'image/webp', buffer: file.buffer };
}

export const NOTICE_OCR_DISCLAIMER =
  'Notice extraction reflects only content visible in the uploaded image and may miss blurred or handwritten details. Verify critical dates and rules with the original official notice. Uploaded images are processed in memory and not stored.';

function normalizeClarity(raw: unknown): 'clear' | 'unclear' {
  return raw === 'unclear' ? 'unclear' : 'clear';
}

export function validateNoticeAnalysisJson(
  rawText: string,
  language: ChatLanguage,
): NoticeScanResult {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AppError(
      'Unable to parse structured notice analysis from AI response. Please retry.',
      502,
      'INVALID_NOTICE_ANALYSIS',
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError(
      'Notice analysis response had an unexpected format. Please retry.',
      502,
      'INVALID_NOTICE_ANALYSIS',
    );
  }

  const obj = parsed as Record<string, unknown>;
  const isReadableNotice = obj.isReadableNotice === true;
  const headline = sanitizePlainText(obj.headline, 180) || 'Unclear';
  const summary =
    sanitizePlainText(obj.summary, 1200) ||
    'The uploaded image could not be read clearly enough to summarize.';
  const extractedText = sanitizePlainText(obj.extractedText, 4000) || '';

  const datesAndDeadlines: NoticeDateItem[] = [];
  if (Array.isArray(obj.datesAndDeadlines)) {
    for (const entry of obj.datesAndDeadlines.slice(0, 12)) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const item = entry as Record<string, unknown>;
      const label = sanitizePlainText(item.label, 80);
      const value = sanitizePlainText(item.value, 160);
      if (label && value) {
        datesAndDeadlines.push({
          label,
          value,
          clarity: normalizeClarity(item.clarity),
        });
      }
    }
  }

  const venues: NoticeDetailItem[] = [];
  if (Array.isArray(obj.venues)) {
    for (const entry of obj.venues.slice(0, 8)) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const item = entry as Record<string, unknown>;
      const value = sanitizePlainText(item.value, 160);
      if (value) {
        venues.push({
          value,
          clarity: normalizeClarity(item.clarity),
        });
      }
    }
  }

  const organizers: NoticeDetailItem[] = [];
  if (Array.isArray(obj.organizers)) {
    for (const entry of obj.organizers.slice(0, 8)) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const item = entry as Record<string, unknown>;
      const value = sanitizePlainText(item.value, 160);
      if (value) {
        organizers.push({
          value,
          clarity: normalizeClarity(item.clarity),
        });
      }
    }
  }

  const requiredActions: string[] = [];
  if (Array.isArray(obj.requiredActions)) {
    for (const entry of obj.requiredActions.slice(0, 10)) {
      const clean = sanitizePlainText(entry, 240);
      if (clean) {
        requiredActions.push(clean);
      }
    }
  }

  const unclearDetails: string[] = [];
  if (Array.isArray(obj.unclearDetails)) {
    for (const entry of obj.unclearDetails.slice(0, 10)) {
      const clean = sanitizePlainText(entry, 220);
      if (clean) {
        unclearDetails.push(clean);
      }
    }
  }

  return {
    isReadableNotice,
    language,
    headline,
    summary,
    extractedText,
    datesAndDeadlines,
    venues,
    organizers,
    requiredActions,
    unclearDetails,
    disclaimer: NOTICE_OCR_DISCLAIMER,
  };
}
