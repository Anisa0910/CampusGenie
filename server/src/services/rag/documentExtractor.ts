import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { AppError } from '../../middleware/errorHandler.ts';

export interface ExtractedSegment {
  pageNumber?: number;
  text: string;
}

function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitByFormFeedIfPresent(raw: string): ExtractedSegment[] {
  if (raw.includes('\f')) {
    const pages = raw.split('\f');
    const segments: ExtractedSegment[] = [];
    for (let i = 0; i < pages.length; i += 1) {
      const cleaned = normalizeText(pages[i] ?? '');
      if (cleaned) {
        segments.push({ pageNumber: i + 1, text: cleaned });
      }
    }
    if (segments.length > 0) {
      return segments;
    }
  }
  const text = normalizeText(raw);
  return text ? [{ pageNumber: undefined, text }] : [];
}

export async function extractDocumentSegments(
  buffer: Buffer,
  extension: '.pdf' | '.docx' | '.txt' | '.md',
): Promise<ExtractedSegment[]> {
  if (extension === '.pdf') {
    try {
      const result = await extractText(new Uint8Array(buffer), { mergePages: false });
      const pages = Array.isArray(result.text)
        ? result.text
        : typeof result.text === 'string'
          ? [result.text]
          : [];

      const segments: ExtractedSegment[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        const cleaned = normalizeText(pages[i] ?? '');
        if (cleaned) {
          segments.push({
            pageNumber: i + 1,
            text: cleaned,
          });
        }
      }

      if (segments.length === 0) {
        throw new AppError(
          'No selectable text could be extracted from this PDF. Scanned image-only PDFs are not supported in Knowledge Hub yet.',
          400,
          'PDF_NO_TEXT',
        );
      }

      return segments;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        'Failed to parse the uploaded PDF file. Ensure it is not corrupted or password-protected.',
        400,
        'PDF_EXTRACTION_FAILED',
      );
    }
  }

  if (extension === '.docx') {
    try {
      const result = await mammoth.extractRawText({ buffer });
      const segments = splitByFormFeedIfPresent(result.value ?? '');
      if (segments.length === 0) {
        throw new AppError(
          'No readable text could be extracted from this DOCX document.',
          400,
          'DOCX_NO_TEXT',
        );
      }
      return segments;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        'Failed to parse the uploaded DOCX file. Ensure it is a valid Word document.',
        400,
        'DOCX_EXTRACTION_FAILED',
      );
    }
  }

  const segments = splitByFormFeedIfPresent(buffer.toString('utf8'));
  if (segments.length === 0) {
    throw new AppError('The uploaded text document is empty.', 400, 'EMPTY_TEXT');
  }

  return segments;
}
