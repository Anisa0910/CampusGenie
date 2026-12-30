import type { NextFunction, Response } from 'express';
import type { AdminAuthenticatedRequest } from '../middleware/adminAuth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  ingestUploadedDocument,
  removeDocumentFully,
  retryDocumentProcessing,
} from '../services/rag/ingestionService.ts';
import {
  isPineconeConfigured,
  updateDocumentVisibilityInPinecone,
} from '../services/rag/pineconeService.ts';
import {
  listAdminDocuments,
  updateDocumentVisibility,
} from '../services/rag/ragStore.ts';
import {
  validateDocumentId,
  validateDocumentMetadata,
} from '../validators/documentValidator.ts';

function sanitizeDocumentForAdminResponse(doc: Awaited<ReturnType<typeof listAdminDocuments>>[number]) {
  // Never expose private server storageKey/path to client
  const { storageKey: _omitted, ...safe } = doc;
  return safe;
}

export async function getAdminDocuments(
  _req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const docs = await listAdminDocuments();
    res.status(200).json({
      documents: docs.map(sanitizeDocumentForAdminResponse),
    });
  } catch (error) {
    next(error);
  }
}

export async function uploadAdminDocument(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const adminId = req.adminUser?.id;
    if (!adminId) {
      throw new AppError('Administrator authorization required.', 401, 'ADMIN_UNAUTHORIZED');
    }

    const metadata = validateDocumentMetadata(req.body);
    const doc = await ingestUploadedDocument({
      file: req.file,
      title: metadata.title,
      category: metadata.category,
      accessScope: metadata.accessScope,
      courseCode: metadata.courseCode,
      semesterNumber: metadata.semesterNumber,
      subjectCode: metadata.subjectCode,
      adminId,
    });

    const statusCode = doc.status === 'failed' ? 202 : 201;
    res.status(statusCode).json({
      document: sanitizeDocumentForAdminResponse(doc),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminDocument(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const documentId = validateDocumentId(req.params.id);
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      throw new AppError('Invalid update payload.', 400, 'INVALID_REQUEST');
    }

    const updates: { isActive?: boolean; accessScope?: 'approved_campus' | 'admin_only' } = {};
    if (typeof body.isActive === 'boolean') {
      updates.isActive = body.isActive;
    }
    if (body.accessScope === 'approved_campus' || body.accessScope === 'admin_only') {
      updates.accessScope = body.accessScope;
    }

    if (updates.isActive === undefined && updates.accessScope === undefined) {
      throw new AppError('No valid fields provided for update.', 400, 'EMPTY_UPDATE');
    }

    const updated = await updateDocumentVisibility(documentId, updates);
    if (isPineconeConfigured() && updated.status === 'indexed') {
      await updateDocumentVisibilityInPinecone({
        documentId: updated.id,
        chunkCount: updated.chunkCount,
        isActive: updates.isActive,
        accessScope: updates.accessScope,
      }).catch(() => {
        // Keep metadata update successful even if remote vector sync fails transiently
      });
    }
    res.status(200).json({
      document: sanitizeDocumentForAdminResponse(updated),
    });
  } catch (error) {
    next(error);
  }
}

export async function retryAdminDocument(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const documentId = validateDocumentId(req.params.id);
    const updated = await retryDocumentProcessing(documentId);
    res.status(200).json({
      document: sanitizeDocumentForAdminResponse(updated),
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteAdminDocument(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const documentId = validateDocumentId(req.params.id);
    await removeDocumentFully(documentId);
    res.status(200).json({ deleted: true, documentId });
  } catch (error) {
    next(error);
  }
}
