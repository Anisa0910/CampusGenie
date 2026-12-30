import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type DocumentAccessScope,
  type DocumentCategory,
  type DocumentProcessingStatus,
  type StudentCourse,
  type StudentSemester,
} from '../../models/types.ts';
import { isPineconeConfigured, PINECONE_EMBEDDING_MODEL } from './pineconeService.ts';
import { ensureKnowledgeBaseSeeded } from './seedKnowledgeDocuments.ts';

export type RetrievalMethod =
  | 'pinecone_integrated'
  | 'atlas_vector_search'
  | 'vector_cosine_and_keyword_fallback';

export interface StoredKnowledgeDocument {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  subjectCode?: string;
  isActive: boolean;
  uploadedBy: string;
  status: DocumentProcessingStatus;
  processingError?: string;
  chunkCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicKnowledgeDocument {
  id: string;
  title: string;
  fileName?: string;
  category: DocumentCategory;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  subjectCode?: string;
  chunkCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredDocumentChunk {
  id: string;
  documentId: string;
  chunkText: string;
  embedding: number[];
  embeddingModel: string;
  pageNumber?: number;
  sectionTitle?: string;
  chunkIndex: number;
}

export interface RetrievedChunkMatch {
  chunk: StoredDocumentChunk;
  document: PublicKnowledgeDocument;
  score: number;
  vectorScore: number;
  keywordScore: number;
}

interface MongoDocRecord {
  _id: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  subjectCode?: string;
  isActive: boolean;
  uploadedBy: string;
  status: DocumentProcessingStatus;
  processingError?: string;
  chunkCount: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MongoChunkRecord {
  _id: string;
  documentId: string;
  chunkText: string;
  embedding: number[];
  embeddingModel: string;
  pageNumber?: number;
  sectionTitle?: string;
  chunkIndex: number;
}

const memoryDocuments = new Map<string, MongoDocRecord>();
const memoryChunks = new Map<string, MongoChunkRecord[]>();
let ragIndexesEnsured = false;

async function getDb(): Promise<Db | null> {
  const db = await tryConnectToDatabase();
  if (!db) {
    await ensureKnowledgeBaseSeeded(null, memoryDocuments, memoryChunks);
    return null;
  }
  try {
    if (!ragIndexesEnsured) {
      await Promise.all([
        db.collection<MongoDocRecord>(COLLECTIONS.documents).createIndex({ isActive: 1, accessScope: 1, status: 1 }),
        db.collection<MongoChunkRecord>(COLLECTIONS.documentChunks).createIndex({ documentId: 1, chunkIndex: 1 }),
      ]);
      ragIndexesEnsured = true;
    }
    await ensureKnowledgeBaseSeeded(db, memoryDocuments, memoryChunks);
    return db;
  } catch {
    await ensureKnowledgeBaseSeeded(null, memoryDocuments, memoryChunks);
    return null;
  }
}

function toStoredDocument(doc: MongoDocRecord): StoredKnowledgeDocument {
  return {
    id: doc._id,
    title: doc.title,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    fileSizeBytes: doc.fileSizeBytes,
    storageKey: doc.storageKey,
    category: doc.category,
    accessScope: doc.accessScope,
    courseCode: doc.courseCode,
    semesterNumber: doc.semesterNumber,
    subjectCode: doc.subjectCode,
    isActive: doc.isActive,
    uploadedBy: doc.uploadedBy,
    status: doc.status,
    processingError: doc.processingError,
    chunkCount: doc.chunkCount,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toPublicDocument(doc: MongoDocRecord): PublicKnowledgeDocument {
  return {
    id: doc._id,
    title: doc.title,
    fileName: doc.fileName,
    category: doc.category,
    courseCode: doc.courseCode,
    semesterNumber: doc.semesterNumber,
    subjectCode: doc.subjectCode,
    chunkCount: doc.chunkCount,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toStoredChunk(chunk: MongoChunkRecord): StoredDocumentChunk {
  return {
    id: chunk._id,
    documentId: chunk.documentId,
    chunkText: chunk.chunkText,
    embedding: chunk.embedding,
    embeddingModel: chunk.embeddingModel,
    pageNumber: chunk.pageNumber,
    sectionTitle: chunk.sectionTitle,
    chunkIndex: chunk.chunkIndex,
  };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in',
  'for', 'with', 'about', 'what', 'when', 'where', 'who', 'how', 'are', 'was',
  'were', 'be', 'by', 'this', 'that', 'from', 'it', 'our', 'my', 'your', 'can',
  'do', 'does', 'tell', 'me', 'please', 'college', 'campus', 'document', 'documents',
]);

function extractSearchTerms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function computeKeywordScore(queryTerms: string[], targetText: string): number {
  if (queryTerms.length === 0) {
    return 0;
  }
  const lower = targetText.toLowerCase();
  let hits = 0;
  for (const term of queryTerms) {
    if (lower.includes(term)) {
      hits += 1;
    }
  }
  return hits / queryTerms.length;
}

export async function createDocumentRecord(params: {
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  subjectCode?: string;
  uploadedBy: string;
}): Promise<StoredKnowledgeDocument> {
  const db = await getDb();
  const now = new Date();
  const doc: MongoDocRecord = {
    _id: `doc_${crypto.randomBytes(8).toString('hex')}`,
    title: params.title,
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSizeBytes: params.fileSizeBytes,
    storageKey: params.storageKey,
    category: params.category,
    accessScope: params.accessScope,
    courseCode: params.courseCode,
    semesterNumber: params.semesterNumber,
    subjectCode: params.subjectCode,
    isActive: true,
    uploadedBy: params.uploadedBy,
    status: 'processing',
    chunkCount: 0,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    await db.collection<MongoDocRecord>(COLLECTIONS.documents).insertOne(doc);
  } else {
    memoryDocuments.set(doc._id, doc);
    memoryChunks.set(doc._id, []);
  }
  return toStoredDocument(doc);
}

export async function saveIndexedDocumentChunks(
  documentId: string,
  chunks: Array<{
    chunkIndex: number;
    chunkText: string;
    embedding: number[];
    embeddingModel?: string;
    pageNumber?: number;
    sectionTitle?: string;
  }>,
): Promise<StoredKnowledgeDocument> {
  const db = await getDb();
  const now = new Date();
  const chunkRecords: MongoChunkRecord[] = chunks.map((c) => ({
    _id: `chk_${crypto.randomBytes(8).toString('hex')}`,
    documentId,
    chunkText: c.chunkText,
    embedding: c.embedding,
    embeddingModel: c.embeddingModel || PINECONE_EMBEDDING_MODEL,
    pageNumber: c.pageNumber,
    sectionTitle: c.sectionTitle,
    chunkIndex: c.chunkIndex,
  }));

  if (db) {
    await db.collection<MongoChunkRecord>(COLLECTIONS.documentChunks).deleteMany({ documentId });
    if (chunkRecords.length > 0) {
      await db.collection<MongoChunkRecord>(COLLECTIONS.documentChunks).insertMany(chunkRecords);
    }
    const updated = await db.collection<MongoDocRecord>(COLLECTIONS.documents).findOneAndUpdate(
      { _id: documentId },
      {
        $set: {
          status: 'indexed',
          chunkCount: chunkRecords.length,
          updatedAt: now,
        },
        $unset: { processingError: '' },
      },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    return toStoredDocument(updated);
  }

  const doc = memoryDocuments.get(documentId);
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  memoryChunks.set(documentId, chunkRecords);
  doc.status = 'indexed';
  doc.chunkCount = chunkRecords.length;
  doc.processingError = undefined;
  doc.updatedAt = now;
  return toStoredDocument(doc);
}

export async function markDocumentFailed(
  documentId: string,
  errorMessage: string,
): Promise<StoredKnowledgeDocument | null> {
  const db = await getDb();
  const now = new Date();
  if (db) {
    const updated = await db.collection<MongoDocRecord>(COLLECTIONS.documents).findOneAndUpdate(
      { _id: documentId },
      { $set: { status: 'failed', processingError: errorMessage, updatedAt: now } },
      { returnDocument: 'after' },
    );
    return updated ? toStoredDocument(updated) : null;
  }

  const doc = memoryDocuments.get(documentId);
  if (!doc) {
    return null;
  }
  doc.status = 'failed';
  doc.processingError = errorMessage;
  doc.updatedAt = now;
  return toStoredDocument(doc);
}

export async function markDocumentProcessing(documentId: string): Promise<StoredKnowledgeDocument> {
  const db = await getDb();
  const now = new Date();
  if (db) {
    const updated = await db.collection<MongoDocRecord>(COLLECTIONS.documents).findOneAndUpdate(
      { _id: documentId },
      {
        $set: { status: 'processing', updatedAt: now },
        $unset: { processingError: '' },
      },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    return toStoredDocument(updated);
  }

  const doc = memoryDocuments.get(documentId);
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  doc.status = 'processing';
  doc.processingError = undefined;
  doc.updatedAt = now;
  return toStoredDocument(doc);
}

export async function listAdminDocuments(): Promise<StoredKnowledgeDocument[]> {
  const db = await getDb();
  if (db) {
    const docs = await db
      .collection<MongoDocRecord>(COLLECTIONS.documents)
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    return docs.map(toStoredDocument);
  }
  return Array.from(memoryDocuments.values())
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map(toStoredDocument);
}

export async function getAdminDocumentById(documentId: string): Promise<StoredKnowledgeDocument> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<MongoDocRecord>(COLLECTIONS.documents).findOne({ _id: documentId });
    if (!doc) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    return toStoredDocument(doc);
  }
  const doc = memoryDocuments.get(documentId);
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  return toStoredDocument(doc);
}

export async function updateDocumentVisibility(
  documentId: string,
  updates: { isActive?: boolean; accessScope?: DocumentAccessScope },
): Promise<StoredKnowledgeDocument> {
  const db = await getDb();
  const now = new Date();
  const setFields: Partial<MongoDocRecord> = { updatedAt: now };
  if (typeof updates.isActive === 'boolean') {
    setFields.isActive = updates.isActive;
  }
  if (updates.accessScope) {
    setFields.accessScope = updates.accessScope;
  }

  if (db) {
    const updated = await db
      .collection<MongoDocRecord>(COLLECTIONS.documents)
      .findOneAndUpdate({ _id: documentId }, { $set: setFields }, { returnDocument: 'after' });
    if (!updated) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    return toStoredDocument(updated);
  }

  const doc = memoryDocuments.get(documentId);
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  if (typeof updates.isActive === 'boolean') {
    doc.isActive = updates.isActive;
  }
  if (updates.accessScope) {
    doc.accessScope = updates.accessScope;
  }
  doc.updatedAt = now;
  return toStoredDocument(doc);
}

export async function deleteDocumentAndChunks(documentId: string): Promise<StoredKnowledgeDocument> {
  const db = await getDb();
  if (db) {
    const existing = await db.collection<MongoDocRecord>(COLLECTIONS.documents).findOne({ _id: documentId });
    if (!existing) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    await Promise.all([
      db.collection<MongoChunkRecord>(COLLECTIONS.documentChunks).deleteMany({ documentId }),
      db.collection<MongoDocRecord>(COLLECTIONS.documents).deleteOne({ _id: documentId }),
    ]);
    return toStoredDocument(existing);
  }

  const existing = memoryDocuments.get(documentId);
  if (!existing) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  memoryDocuments.delete(documentId);
  memoryChunks.delete(documentId);
  return toStoredDocument(existing);
}

export async function listApprovedStudentDocuments(params?: {
  category?: string;
  query?: string;
}): Promise<{ documents: PublicKnowledgeDocument[]; retrievalMethod: RetrievalMethod }> {
  const db = await getDb();
  const q = params?.query?.trim().toLowerCase() ?? '';
  const cat = params?.category?.trim() ?? '';

  let docs: MongoDocRecord[];
  if (db) {
    const filter: Record<string, unknown> = {
      isActive: true,
      status: 'indexed',
      accessScope: 'approved_campus',
    };
    if (cat && cat !== 'All') {
      filter.category = cat;
    }
    docs = await db
      .collection<MongoDocRecord>(COLLECTIONS.documents)
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
  } else {
    docs = Array.from(memoryDocuments.values())
      .filter(
        (d) =>
          d.isActive &&
          d.status === 'indexed' &&
          d.accessScope === 'approved_campus' &&
          (!cat || cat === 'All' || d.category === cat),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  if (q) {
    docs = docs.filter(
      (d) => d.title.toLowerCase().includes(q) || d.category.toLowerCase().includes(q),
    );
  }

  return {
    documents: docs.map(toPublicDocument),
    retrievalMethod: isPineconeConfigured()
      ? 'pinecone_integrated'
      : 'vector_cosine_and_keyword_fallback',
  };
}

export async function searchApprovedDocumentChunks(params: {
  queryText: string;
  queryEmbedding: number[];
  limit?: number;
  studentCourse?: string;
  studentSemester?: number;
}): Promise<{
  matches: RetrievedChunkMatch[];
  approvedDocumentCount: number;
  retrievalMethod: RetrievalMethod;
}> {
  const limit = params.limit ?? 6;
  const db = await getDb();

  // Enforce document permissions BEFORE retrieval
  let approvedDocs: MongoDocRecord[];
  if (db) {
    approvedDocs = await db
      .collection<MongoDocRecord>(COLLECTIONS.documents)
      .find({
        isActive: true,
        status: 'indexed',
        accessScope: 'approved_campus',
      })
      .toArray();
  } else {
    approvedDocs = Array.from(memoryDocuments.values()).filter(
      (d) => d.isActive && d.status === 'indexed' && d.accessScope === 'approved_campus',
    );
  }

  if (approvedDocs.length === 0) {
    return {
      matches: [],
      approvedDocumentCount: 0,
      retrievalMethod: 'vector_cosine_and_keyword_fallback',
    };
  }

  const docMap = new Map<string, PublicKnowledgeDocument>();
  for (const doc of approvedDocs) {
    docMap.set(doc._id, toPublicDocument(doc));
  }
  const allowedDocIds = Array.from(docMap.keys());
  const queryTerms = extractSearchTerms(params.queryText);

  // Attempt MongoDB Atlas $vectorSearch first when connected
  if (db && params.queryEmbedding.length > 0) {
    try {
      const vectorResults = await db
        .collection<MongoChunkRecord>(COLLECTIONS.documentChunks)
        .aggregate<MongoChunkRecord & { vectorScore?: number }>([
          {
            $vectorSearch: {
              index: 'document_chunks_vector_index',
              path: 'embedding',
              queryVector: params.queryEmbedding,
              numCandidates: Math.max(limit * 8, 40),
              limit,
              filter: { documentId: { $in: allowedDocIds } },
            },
          },
          {
            $project: {
              _id: 1,
              documentId: 1,
              chunkText: 1,
              embedding: 1,
              embeddingModel: 1,
              pageNumber: 1,
              sectionTitle: 1,
              chunkIndex: 1,
              vectorScore: { $meta: 'vectorSearchScore' },
            },
          },
        ])
        .toArray();

      if (vectorResults.length > 0) {
        const matches: RetrievedChunkMatch[] = [];
        for (const row of vectorResults) {
          const doc = docMap.get(row.documentId);
          if (!doc) {
            continue;
          }
          const vectorScore = typeof row.vectorScore === 'number' ? row.vectorScore : 0;
          const keywordScore = computeKeywordScore(
            queryTerms,
            `${doc.title} ${doc.category} ${doc.courseCode ?? ''} ${doc.subjectCode ?? ''} ${row.sectionTitle ?? ''} ${row.chunkText}`,
          );
          let score = vectorScore * 0.75 + keywordScore * 0.25;
          if (params.studentCourse && (doc.courseCode === params.studentCourse || doc.courseCode === 'ALL')) {
            score += 0.08;
          }
          matches.push({
            chunk: toStoredChunk(row),
            document: doc,
            score,
            vectorScore,
            keywordScore,
          });
        }
        matches.sort((a, b) => b.score - a.score);
        return {
          matches: matches.slice(0, limit),
          approvedDocumentCount: approvedDocs.length,
          retrievalMethod: 'atlas_vector_search',
        };
      }
    } catch {
      // Atlas Vector Search index may not exist yet — fall back transparently below
    }
  }

  // Transparent vector cosine similarity + keyword overlap fallback
  const candidateChunks: MongoChunkRecord[] = db
    ? await db
        .collection<MongoChunkRecord>(COLLECTIONS.documentChunks)
        .find({ documentId: { $in: allowedDocIds } })
        .toArray()
    : allowedDocIds.flatMap((id) => memoryChunks.get(id) ?? []);

  const scored: RetrievedChunkMatch[] = [];
  for (const chunk of candidateChunks) {
    const doc = docMap.get(chunk.documentId);
    if (!doc) {
      continue;
    }
    const hasVector = params.queryEmbedding.length > 0 && chunk.embedding.length > 0;
    const vectorScore = hasVector ? cosineSimilarity(params.queryEmbedding, chunk.embedding) : 0;
    const keywordScore = computeKeywordScore(
      queryTerms,
      `${doc.title} ${doc.category} ${doc.courseCode ?? ''} ${doc.subjectCode ?? ''} ${chunk.sectionTitle ?? ''} ${chunk.chunkText}`,
    );

    let score = hasVector ? vectorScore * 0.72 + keywordScore * 0.28 : keywordScore;
    if (params.studentCourse && (doc.courseCode === params.studentCourse || doc.courseCode === 'ALL')) {
      score += 0.08;
    }

    scored.push({
      chunk: toStoredChunk(chunk),
      document: doc,
      score,
      vectorScore,
      keywordScore,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  return {
    matches: scored.slice(0, limit),
    approvedDocumentCount: approvedDocs.length,
    retrievalMethod: 'vector_cosine_and_keyword_fallback',
  };
}
