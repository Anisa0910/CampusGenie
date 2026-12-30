import { Pinecone, type Index, type RecordMetadata } from '@pinecone-database/pinecone';
import { getServerConfig } from '../../config/env.ts';
import type {
  DocumentAccessScope,
  DocumentCategory,
  StudentCourse,
  StudentSemester,
} from '../../models/types.ts';

export const PINECONE_EMBEDDING_MODEL = 'llama-text-embed-v2';
export const PINECONE_VECTOR_DIMENSION = 1024;
export const PINECONE_METRIC = 'cosine';
export const PINECONE_TEXT_FIELD = 'chunk_text';

const UPSERT_BATCH_SIZE = 48; // Safely under Pinecone's 96-record integrated inference limit

export type PineconeConnectionStatus = 'connected' | 'not_configured' | 'unavailable';
export type PineconeApiMode = 'documents' | 'records';

export interface PineconeHealth {
  configured: boolean;
  status: PineconeConnectionStatus;
  indexName: string;
  namespace: string;
  apiMode?: PineconeApiMode;
  embeddingModel: string;
  dimension: number;
  metric: string;
  textField: string;
  recordCount: number | null;
  message: string;
}

export interface PineconeChunkMetadata extends RecordMetadata {
  documentId: string;
  title: string;
  fileName: string;
  category: string;
  accessScope: string;
  isActive: boolean;
  chunkIndex: number;
  chunk_text: string;
  uploadedAt: string;
  version: number;
}

export interface PineconeSearchHit {
  id: string;
  score: number;
  documentId: string;
  title: string;
  fileName: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  isActive: boolean;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  subjectCode?: string;
  pageNumber?: number;
  sectionTitle?: string;
  chunkIndex: number;
  chunkText: string;
  uploadedAt: string;
  version: number;
}

interface ResolvedIndexMeta {
  indexName: string;
  host: string;
  apiMode: PineconeApiMode;
  textField: string;
  storeText: boolean;
  embeddingModel: string;
  dimension: number;
  metric: string;
  ready: boolean;
}

let cachedApiKey: string | null = null;
let cachedClient: Pinecone | null = null;
let cachedMeta: ResolvedIndexMeta | null = null;

export function isPineconeConfigured(): boolean {
  return Boolean(getServerConfig().pineconeApiKey);
}

export function getPineconeClient(): Pinecone | null {
  const { pineconeApiKey } = getServerConfig();
  if (!pineconeApiKey) {
    return null;
  }
  if (!cachedClient || cachedApiKey !== pineconeApiKey) {
    cachedClient = new Pinecone({ apiKey: pineconeApiKey });
    cachedApiKey = pineconeApiKey;
    cachedMeta = null;
  }
  return cachedClient;
}

function extractIndexMeta(
  description: Awaited<ReturnType<Pinecone['indexes']['describe']>>,
  fallbackIndexName: string,
  hostOverride?: string,
): ResolvedIndexMeta {
  const host = hostOverride
    ? hostOverride.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    : description.privateHost || description.host;
  if (!host) {
    throw new Error(`Pinecone index "${fallbackIndexName}" did not return a host URL.`);
  }

  let apiMode: PineconeApiMode = 'records';
  let textField = PINECONE_TEXT_FIELD;
  let storeText = true;
  let embeddingModel = PINECONE_EMBEDDING_MODEL;
  let dimension = PINECONE_VECTOR_DIMENSION;
  let metric = PINECONE_METRIC;

  interface SchemaFieldLike {
    type?: string;
    storeText?: boolean;
    embed?: { model?: string; dimension?: number; metric?: string };
    model?: string;
    dimension?: number | null;
    metric?: string;
  }
  const fields = (description.schema?.fields ?? {}) as Record<string, SchemaFieldLike | undefined>;
  const entries = Object.entries(fields) as Array<[string, SchemaFieldLike | undefined]>;

  // Detect Pinecone Document-Schema index (string field carrying `embed`)
  const preferredDocField = fields[PINECONE_TEXT_FIELD];
  if (preferredDocField?.type === 'string' && preferredDocField.embed) {
    apiMode = 'documents';
    textField = PINECONE_TEXT_FIELD;
    storeText = preferredDocField.storeText !== false;
    embeddingModel = preferredDocField.embed.model || embeddingModel;
    dimension =
      typeof preferredDocField.embed.dimension === 'number'
        ? preferredDocField.embed.dimension
        : dimension;
    metric = preferredDocField.embed.metric || metric;
  } else {
    const anyDocEmbed = entries.find(([, cfg]) => cfg?.type === 'string' && cfg.embed);
    if (anyDocEmbed && anyDocEmbed[1]) {
      const [fieldName, cfg] = anyDocEmbed;
      apiMode = 'documents';
      textField = fieldName;
      storeText = cfg.storeText !== false;
      embeddingModel = cfg.embed?.model || embeddingModel;
      dimension =
        typeof cfg.embed?.dimension === 'number' ? cfg.embed.dimension : dimension;
      metric = cfg.embed?.metric || metric;
    } else {
      // Legacy Records API integrated index (`semantic_text` field)
      const semanticEntry =
        preferredDocField?.type === 'semantic_text'
          ? ([PINECONE_TEXT_FIELD, preferredDocField] as const)
          : entries.find(([, cfg]) => cfg?.type === 'semantic_text');
      if (semanticEntry && semanticEntry[1]) {
        const [fieldName, cfg] = semanticEntry;
        apiMode = 'records';
        textField = fieldName;
        storeText = true;
        embeddingModel = cfg.model || embeddingModel;
        dimension = typeof cfg.dimension === 'number' ? cfg.dimension : dimension;
        metric = cfg.metric || metric;
      }
    }
  }

  return {
    indexName: description.name || fallbackIndexName,
    host,
    apiMode,
    textField,
    storeText,
    embeddingModel,
    dimension,
    metric,
    ready: Boolean(description.status?.ready),
  };
}

async function resolveIndexMeta(client: Pinecone, forceRefresh = false): Promise<ResolvedIndexMeta> {
  const { pineconeIndexName, pineconeHost } = getServerConfig();
  if (!forceRefresh && cachedMeta && cachedMeta.indexName === pineconeIndexName) {
    return cachedMeta;
  }
  const description = await client.indexes.describe(pineconeIndexName);
  const meta = extractIndexMeta(description, pineconeIndexName, pineconeHost);
  cachedMeta = meta;
  return meta;
}

export async function getPineconeIndex(
  namespaceOverride?: string,
): Promise<{ index: Index<PineconeChunkMetadata>; meta: ResolvedIndexMeta } | null> {
  const client = getPineconeClient();
  if (!client) {
    return null;
  }
  const { pineconeIndexName, pineconeNamespace } = getServerConfig();
  const meta = await resolveIndexMeta(client);
  const index = client.index<PineconeChunkMetadata>({
    name: pineconeIndexName,
    host: meta.host,
    namespace: namespaceOverride ?? pineconeNamespace,
  });
  return { index, meta };
}

function sanitizePineconeError(err: unknown): string {
  if (!(err instanceof Error)) {
    return 'UnknownError';
  }
  const msg = err.message || '';
  if (/401|403|unauthorized|forbidden|invalid.*api.*key/i.test(msg)) {
    return 'Authentication failed. Verify PINECONE_API_KEY in server secrets.';
  }
  if (/404|not found/i.test(msg)) {
    return 'Pinecone index not found. Verify PINECONE_INDEX_NAME exists in your project.';
  }
  if (/timeout|ETIMEDOUT|ENOTFOUND|fetch failed/i.test(msg)) {
    return 'Unable to reach Pinecone service.';
  }
  return `${err.name || 'PineconeError'}: ${msg.replace(/pcsk_[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 220)}`;
}

export async function getPineconeHealth(): Promise<PineconeHealth> {
  const { pineconeApiKey, pineconeIndexName, pineconeNamespace } = getServerConfig();

  if (!pineconeApiKey) {
    return {
      configured: false,
      status: 'not_configured',
      indexName: pineconeIndexName,
      namespace: pineconeNamespace,
      embeddingModel: PINECONE_EMBEDDING_MODEL,
      dimension: PINECONE_VECTOR_DIMENSION,
      metric: PINECONE_METRIC,
      textField: PINECONE_TEXT_FIELD,
      recordCount: null,
      message: 'PINECONE_API_KEY is not configured in server environment secrets.',
    };
  }

  try {
    const client = getPineconeClient();
    if (!client) {
      throw new Error('Pinecone client unavailable.');
    }
    const meta = await resolveIndexMeta(client, true);
    const index = client.index<PineconeChunkMetadata>({
      name: pineconeIndexName,
      host: meta.host,
      namespace: pineconeNamespace,
    });
    const stats = await index.describeIndexStats();
    const nsStats = stats?.namespaces?.[pineconeNamespace];
    const recordCount =
      typeof nsStats?.recordCount === 'number'
        ? nsStats.recordCount
        : typeof stats?.totalRecordCount === 'number'
          ? stats.totalRecordCount
          : 0;

    return {
      configured: true,
      status: meta.ready ? 'connected' : 'unavailable',
      indexName: meta.indexName,
      namespace: pineconeNamespace,
      apiMode: meta.apiMode,
      embeddingModel: meta.embeddingModel,
      dimension: meta.dimension,
      metric: meta.metric,
      textField: meta.textField,
      recordCount,
      message: meta.ready
        ? `Connected to Pinecone index "${meta.indexName}" (${meta.embeddingModel}, ${meta.dimension}-dim ${meta.metric}, ${meta.apiMode} API).`
        : `Pinecone index "${meta.indexName}" is not ready yet.`,
    };
  } catch (err) {
    return {
      configured: true,
      status: 'unavailable',
      indexName: pineconeIndexName,
      namespace: pineconeNamespace,
      embeddingModel: PINECONE_EMBEDDING_MODEL,
      dimension: PINECONE_VECTOR_DIMENSION,
      metric: PINECONE_METRIC,
      textField: PINECONE_TEXT_FIELD,
      recordCount: null,
      message: sanitizePineconeError(err),
    };
  }
}

export function buildPineconeRecordId(documentId: string, chunkIndex: number): string {
  return `${documentId}::chk_${chunkIndex}`;
}

export async function upsertDocumentChunksToPinecone(params: {
  document: {
    id: string;
    title: string;
    fileName: string;
    category: DocumentCategory;
    accessScope: DocumentAccessScope;
    isActive: boolean;
    courseCode?: StudentCourse | 'ALL';
    semesterNumber?: StudentSemester;
    subjectCode?: string;
    version: number;
    createdAt: string;
  };
  chunks: Array<{
    chunkIndex: number;
    chunkText: string;
    pageNumber?: number;
    sectionTitle?: string;
  }>;
  namespaceOverride?: string;
}): Promise<{ upsertedCount: number; recordIds: string[] }> {
  const handle = await getPineconeIndex(params.namespaceOverride);
  if (!handle) {
    throw new Error('Pinecone is not configured on the server.');
  }
  const { index, meta } = handle;

  const recordIds: string[] = [];
  const baseRecords = params.chunks
    .filter((c) => c.chunkText.trim().length > 0)
    .map((chunk) => {
      const id = buildPineconeRecordId(params.document.id, chunk.chunkIndex);
      recordIds.push(id);
      const record: Record<string, unknown> = {
        _id: id,
        documentId: params.document.id,
        title: params.document.title,
        fileName: params.document.fileName,
        category: params.document.category,
        accessScope: params.document.accessScope,
        isActive: params.document.isActive,
        chunkIndex: chunk.chunkIndex,
        uploadedAt: params.document.createdAt,
        version: params.document.version,
        [meta.textField]: chunk.chunkText,
      };

      // If the document schema sets storeText: false on the embedded field, preserve text in metadata
      if (meta.apiMode === 'documents' && !meta.storeText) {
        record.chunkBody = chunk.chunkText;
      }
      if (params.document.courseCode) {
        record.courseCode = params.document.courseCode;
      }
      if (typeof params.document.semesterNumber === 'number') {
        record.semesterNumber = params.document.semesterNumber;
      }
      if (params.document.subjectCode) {
        record.subjectCode = params.document.subjectCode;
      }
      if (typeof chunk.pageNumber === 'number') {
        record.pageNumber = chunk.pageNumber;
      }
      if (chunk.sectionTitle) {
        record.sectionTitle = chunk.sectionTitle;
      }
      return record;
    });

  for (let i = 0; i < baseRecords.length; i += UPSERT_BATCH_SIZE) {
    const batch = baseRecords.slice(i, i + UPSERT_BATCH_SIZE);
    if (meta.apiMode === 'documents') {
      await index.upsertDocuments({
        documents: batch as Array<{ _id: string } & Record<string, unknown>>,
      });
    } else {
      await index.upsertRecords({
        records: batch as Array<PineconeChunkMetadata & { _id: string }>,
      });
    }
  }

  return { upsertedCount: baseRecords.length, recordIds };
}

export async function updateDocumentVisibilityInPinecone(params: {
  documentId: string;
  chunkCount: number;
  isActive?: boolean;
  accessScope?: DocumentAccessScope;
  namespaceOverride?: string;
}): Promise<void> {
  const handle = await getPineconeIndex(params.namespaceOverride);
  if (!handle || params.chunkCount <= 0) {
    return;
  }
  const { index, meta } = handle;

  const metadataPatch: Partial<RecordMetadata> = {};
  if (typeof params.isActive === 'boolean') {
    metadataPatch.isActive = params.isActive;
  }
  if (params.accessScope) {
    metadataPatch.accessScope = params.accessScope;
  }
  if (Object.keys(metadataPatch).length === 0) {
    return;
  }

  if (meta.apiMode === 'documents') {
    await index.updateDocuments({
      filter: { documentId: { $eq: params.documentId } },
      setFields: metadataPatch,
    });
    return;
  }

  const updates: Promise<void>[] = [];
  for (let i = 0; i < params.chunkCount; i += 1) {
    const id = buildPineconeRecordId(params.documentId, i);
    updates.push(
      index
        .update({
          id,
          metadata: metadataPatch,
        })
        .then(
          () => undefined,
          () => undefined,
        ),
    );
  }
  await Promise.all(updates);
}

export async function deleteDocumentVectorsFromPinecone(
  documentId: string,
  knownChunkCount = 0,
  namespaceOverride?: string,
): Promise<void> {
  const handle = await getPineconeIndex(namespaceOverride);
  if (!handle) {
    return;
  }
  const { index, meta } = handle;

  if (meta.apiMode === 'documents') {
    try {
      await index.deleteDocuments({
        filter: { documentId: { $eq: documentId } },
      });
      return;
    } catch {
      if (knownChunkCount > 0) {
        const ids: string[] = [];
        for (let i = 0; i < knownChunkCount; i += 1) {
          ids.push(buildPineconeRecordId(documentId, i));
        }
        for (let i = 0; i < ids.length; i += 100) {
          await index.deleteDocuments({ ids: ids.slice(i, i + 100) });
        }
      }
      return;
    }
  }

  try {
    await index.deleteMany({
      filter: { documentId: { $eq: documentId } },
    });
    return;
  } catch {
    // Fallback to deleting by deterministic chunk IDs if serverless metadata delete is unsupported
  }

  if (knownChunkCount > 0) {
    const ids: string[] = [];
    for (let i = 0; i < knownChunkCount; i += 1) {
      ids.push(buildPineconeRecordId(documentId, i));
    }
    for (let i = 0; i < ids.length; i += 100) {
      await index.deleteMany({ ids: ids.slice(i, i + 100) });
    }
  }
}

export async function searchPineconeChunks(params: {
  queryText: string;
  topK?: number;
  studentCourse?: string;
  studentSemester?: number;
  category?: string;
  subjectCode?: string;
  includeAdminOnly?: boolean;
  namespaceOverride?: string;
}): Promise<PineconeSearchHit[]> {
  const handle = await getPineconeIndex(params.namespaceOverride);
  if (!handle) {
    return [];
  }
  const { index, meta } = handle;

  const query = params.queryText.trim();
  if (!query) {
    return [];
  }

  const filter: Record<string, unknown> = {};
  if (!params.includeAdminOnly) {
    filter.accessScope = { $eq: 'approved_campus' };
    filter.isActive = { $eq: true };
  }
  if (params.category && params.category !== 'All') {
    filter.category = { $eq: params.category };
  }
  if (params.subjectCode?.trim()) {
    filter.subjectCode = { $eq: params.subjectCode.trim() };
  }

  const topK = Math.max(1, Math.min(params.topK ?? 8, 25));

  const sharedFields = [
    'documentId',
    'title',
    'fileName',
    'category',
    'accessScope',
    'isActive',
    'courseCode',
    'semesterNumber',
    'subjectCode',
    'pageNumber',
    'sectionTitle',
    'chunkIndex',
    'uploadedAt',
    'version',
  ];

  let rawMatches: Array<{ id: string; score: number; fields: Record<string, unknown> }> = [];

  if (meta.apiMode === 'documents') {
    const includeFields = meta.storeText
      ? [...sharedFields, meta.textField]
      : [...sharedFields, 'chunkBody'];

    const response = await index.searchDocuments({
      scoreBy: [
        {
          type: 'embed',
          field: meta.textField,
          query,
        },
      ],
      topK,
      includeFields,
      ...(Object.keys(filter).length > 0 ? { filter } : {}),
    });

    rawMatches = (response?.matches ?? []).map((m) => ({
      id: m._id,
      score: typeof m._score === 'number' ? m._score : 0,
      fields: m as Record<string, unknown>,
    }));
  } else {
    const response = await index.searchRecords({
      query: {
        topK,
        inputs: { text: query },
        ...(Object.keys(filter).length > 0 ? { filter } : {}),
      },
      fields: [...sharedFields, meta.textField],
    });

    rawMatches = (response?.result?.hits ?? []).map((h) => ({
      id: h._id,
      score: typeof h._score === 'number' ? h._score : 0,
      fields: (h.fields ?? {}) as Record<string, unknown>,
    }));
  }

  const mapped: PineconeSearchHit[] = [];

  for (const hit of rawMatches) {
    const fields = hit.fields;
    const textCandidate =
      typeof fields[meta.textField] === 'string'
        ? (fields[meta.textField] as string)
        : typeof fields.chunk_text === 'string'
          ? fields.chunk_text
          : typeof fields.chunkBody === 'string'
            ? fields.chunkBody
            : '';
    const chunkText = textCandidate.trim();
    const documentId = typeof fields.documentId === 'string' ? fields.documentId : '';
    if (!chunkText || !documentId) {
      continue;
    }

    const courseCode =
      fields.courseCode === 'BCA' ||
      fields.courseCode === 'BBA' ||
      fields.courseCode === 'MCA' ||
      fields.courseCode === 'ALL'
        ? fields.courseCode
        : undefined;
    const semesterNumber =
      typeof fields.semesterNumber === 'number' &&
      Number.isInteger(fields.semesterNumber) &&
      fields.semesterNumber >= 1 &&
      fields.semesterNumber <= 6
        ? (fields.semesterNumber as StudentSemester)
        : undefined;

    let boostedScore = hit.score;
    if (
      params.studentCourse &&
      (courseCode === params.studentCourse || courseCode === 'ALL')
    ) {
      boostedScore += 0.05;
    }
    if (
      typeof params.studentSemester === 'number' &&
      semesterNumber === params.studentSemester
    ) {
      boostedScore += 0.03;
    }

    mapped.push({
      id: hit.id,
      score: boostedScore,
      documentId,
      title: typeof fields.title === 'string' && fields.title ? fields.title : 'College Document',
      fileName: typeof fields.fileName === 'string' && fields.fileName ? fields.fileName : 'document',
      category: (typeof fields.category === 'string' ? fields.category : 'Handbook') as DocumentCategory,
      accessScope:
        fields.accessScope === 'admin_only' ? 'admin_only' : 'approved_campus',
      isActive: fields.isActive !== false,
      courseCode,
      semesterNumber,
      subjectCode:
        typeof fields.subjectCode === 'string' && fields.subjectCode
          ? fields.subjectCode
          : undefined,
      pageNumber:
        typeof fields.pageNumber === 'number' && Number.isFinite(fields.pageNumber)
          ? Math.round(fields.pageNumber)
          : undefined,
      sectionTitle:
        typeof fields.sectionTitle === 'string' && fields.sectionTitle
          ? fields.sectionTitle
          : undefined,
      chunkIndex:
        typeof fields.chunkIndex === 'number' && Number.isFinite(fields.chunkIndex)
          ? Math.round(fields.chunkIndex)
          : 0,
      chunkText,
      uploadedAt:
        typeof fields.uploadedAt === 'string' && fields.uploadedAt
          ? fields.uploadedAt
          : new Date().toISOString(),
      version:
        typeof fields.version === 'number' && Number.isFinite(fields.version)
          ? Math.round(fields.version)
          : 1,
    });
  }

  mapped.sort((a, b) => b.score - a.score);
  return mapped;
}
