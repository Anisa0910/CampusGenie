import type { ExtractedSegment } from './documentExtractor.ts';

export interface TextChunkDraft {
  chunkIndex: number;
  chunkText: string;
  pageNumber?: number;
  sectionTitle?: string;
}

const TARGET_CHUNK_CHARS = 720;
const OVERLAP_CHARS = 120;

function detectSectionHeading(line: string): string | undefined {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 90) {
    return undefined;
  }

  // Markdown heading: # Title
  const mdMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
  if (mdMatch?.[1]) {
    return mdMatch[1].trim();
  }

  // Academic headings: Unit I:, Section 2.1, Chapter 3, Module 4, or numbered heading
  const academicMatch =
    /^(?:unit|section|module|chapter|article|part)\s+[0-9ivxlcdm]+(?:\.[0-9]+)?(?:\s*[:.-]\s*.+)?$/i.test(
      trimmed,
    );
  if (academicMatch) {
    return trimmed;
  }

  const numberedMatch = /^[0-9]+(?:\.[0-9]+)?\s+[A-Z][A-Za-z0-9 ,&-]{2,70}$/.test(trimmed);
  if (numberedMatch) {
    return trimmed;
  }

  return undefined;
}

function splitParagraphIntoWindows(text: string): string[] {
  if (text.length <= TARGET_CHUNK_CHARS) {
    return [text];
  }

  const windows: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + TARGET_CHUNK_CHARS);
    if (end < text.length) {
      const lastBreak = Math.max(
        text.lastIndexOf('\n', end),
        text.lastIndexOf('. ', end),
        text.lastIndexOf(' ', end),
      );
      if (lastBreak > start + Math.floor(TARGET_CHUNK_CHARS * 0.5)) {
        end = lastBreak + 1;
      }
    }

    const slice = text.slice(start, end).trim();
    if (slice) {
      windows.push(slice);
    }

    if (end >= text.length) {
      break;
    }
    start = Math.max(end - OVERLAP_CHARS, start + 1);
  }

  return windows;
}

export function chunkDocumentSegments(segments: ExtractedSegment[]): TextChunkDraft[] {
  const chunks: TextChunkDraft[] = [];
  let currentSection: string | undefined;
  let chunkIndex = 0;

  for (const segment of segments) {
    const paragraphs = segment.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    let buffer = '';
    let bufferSection = currentSection;

    const flushBuffer = () => {
      const clean = buffer.trim();
      if (!clean) {
        return;
      }
      for (const windowText of splitParagraphIntoWindows(clean)) {
        chunks.push({
          chunkIndex,
          chunkText: windowText,
          pageNumber: segment.pageNumber,
          sectionTitle: bufferSection,
        });
        chunkIndex += 1;
      }
      buffer = '';
    };

    for (const para of paragraphs) {
      const firstLine = para.split('\n')[0] ?? '';
      const detectedHeading = detectSectionHeading(firstLine);
      if (detectedHeading) {
        if (buffer.trim()) {
          flushBuffer();
        }
        currentSection = detectedHeading;
        bufferSection = detectedHeading;
      }

      const candidate = buffer ? `${buffer}\n\n${para}` : para;
      if (candidate.length > TARGET_CHUNK_CHARS && buffer.trim()) {
        flushBuffer();
        bufferSection = currentSection;
        buffer = para;
      } else {
        buffer = candidate;
      }
    }

    flushBuffer();
  }

  return chunks;
}
