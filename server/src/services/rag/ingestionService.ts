import type { DocumentAccessScope, DocumentCategory } from '../../models/types.ts';
import { validateUploadedDocumentFile } from '../../validators/documentValidator.ts';
import { chunkDocumentSegments } from './chunker.ts';
import { extractDocumentSegments } from './documentExtractor.ts';
import {
  deleteDocumentVectorsFromPinecone,
  isPineconeConfigured,
  PINECONE_EMBEDDING_MODEL,
  upsertDocumentChunksToPinecone,
} from './pineconeService.ts';
import {
  createPrivateStorageKey,
  deletePrivateFile,
  readPrivateFile,
  savePrivateFile,
} from './privateStorage.ts';
import {
  createDocumentRecord,
  deleteDocumentAndChunks,
  getAdminDocumentById,
  markDocumentFailed,
  markDocumentProcessing,
  saveIndexedDocumentChunks,
  type StoredKnowledgeDocument,
} from './ragStore.ts';

async function processDocumentBuffer(
  document: StoredKnowledgeDocument,
  buffer: Buffer,
  extension: '.pdf' | '.docx' | '.txt' | '.md',
): Promise<StoredKnowledgeDocument> {
  try {
    const segments = await extractDocumentSegments(buffer, extension);
    const chunkDrafts = chunkDocumentSegments(segments);
    if (chunkDrafts.length === 0) {
      throw new Error('Document produced zero text chunks.');
    }

    const usePinecone = isPineconeConfigured();
    if (usePinecone) {
      // Clear any previous chunks for this document before re-indexing
      await deleteDocumentVectorsFromPinecone(document.id, document.chunkCount);
      await upsertDocumentChunksToPinecone({
        document: {
          id: document.id,
          title: document.title,
          fileName: document.fileName,
          category: document.category,
          accessScope: document.accessScope,
          isActive: document.isActive,
          courseCode: document.courseCode,
          semesterNumber: document.semesterNumber,
          subjectCode: document.subjectCode,
          version: document.version,
          createdAt: document.createdAt,
        },
        chunks: chunkDrafts,
      });
    }

    // Store text/metadata chunks WITHOUT incompatible 3072-dim Gemini embeddings
    const chunksForStore = chunkDrafts.map((chunk) => ({
      ...chunk,
      embedding: [] as number[],
      embeddingModel: usePinecone ? PINECONE_EMBEDDING_MODEL : 'keyword_only',
    }));

    return await saveIndexedDocumentChunks(document.id, chunksForStore);
  } catch (error) {
    const safeMessage =
      error instanceof Error
        ? error.message
        : 'Document processing failed. Retry processing when ready.';
    const failedDoc = await markDocumentFailed(document.id, safeMessage);
    if (failedDoc) {
      return failedDoc;
    }
    throw error;
  }
}

export async function ingestUploadedDocument(params: {
  file: Express.Multer.File | undefined;
  title: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: 'BCA' | 'BBA' | 'MCA' | 'ALL';
  semesterNumber?: 1 | 2 | 3 | 4 | 5 | 6;
  subjectCode?: string;
  adminId: string;
}): Promise<StoredKnowledgeDocument> {
  const validatedFile = validateUploadedDocumentFile(params.file);
  const fileBuffer = params.file!.buffer;
  const storageKey = createPrivateStorageKey(validatedFile.extension);

  await savePrivateFile(storageKey, fileBuffer);

  const docRecord = await createDocumentRecord({
    title: params.title,
    fileName: validatedFile.safeFileName,
    mimeType: validatedFile.mimeType,
    fileSizeBytes: fileBuffer.length,
    storageKey,
    category: params.category,
    accessScope: params.accessScope,
    courseCode: params.courseCode,
    semesterNumber: params.semesterNumber,
    subjectCode: params.subjectCode,
    uploadedBy: params.adminId,
  });

  return processDocumentBuffer(docRecord, fileBuffer, validatedFile.extension);
}

export async function retryDocumentProcessing(
  documentId: string,
): Promise<StoredKnowledgeDocument> {
  const existing = await getAdminDocumentById(documentId);
  const processingDoc = await markDocumentProcessing(documentId);

  try {
    const fileBuffer = await readPrivateFile(existing.storageKey);
    const lowerName = existing.fileName.toLowerCase();
    const extension: '.pdf' | '.docx' | '.txt' | '.md' = lowerName.endsWith('.pdf')
      ? '.pdf'
      : lowerName.endsWith('.docx')
        ? '.docx'
        : lowerName.endsWith('.md')
          ? '.md'
          : '.txt';

    return await processDocumentBuffer(
      { ...processingDoc, chunkCount: existing.chunkCount },
      fileBuffer,
      extension,
    );
  } catch (error) {
    const safeMessage =
      error instanceof Error ? error.message : 'Retry failed while reading document.';
    const failedDoc = await markDocumentFailed(documentId, safeMessage);
    if (failedDoc) {
      return failedDoc;
    }
    throw error;
  }
}

export async function removeDocumentFully(documentId: string): Promise<void> {
  const removed = await deleteDocumentAndChunks(documentId);
  if (isPineconeConfigured()) {
    await deleteDocumentVectorsFromPinecone(documentId, removed.chunkCount).catch(() => {
      // Allow local/DB deletion to complete even if remote vector cleanup fails transiently
    });
  }
  await deletePrivateFile(removed.storageKey);
}
