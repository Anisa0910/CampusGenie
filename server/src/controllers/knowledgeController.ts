import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/session.ts';
import {
  isPineconeConfigured,
  searchPineconeChunks,
} from '../services/rag/pineconeService.ts';
import { listApprovedStudentDocuments } from '../services/rag/ragStore.ts';

export async function listKnowledgeDocuments(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
    const result = await listApprovedStudentDocuments({ category, query });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function searchKnowledgeDocuments(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 300) : '';
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const subjectCode =
      typeof req.query.subject === 'string' ? req.query.subject.trim().slice(0, 80) : undefined;
    const rawLimit = Number(req.query.limit ?? 8);
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 20 ? rawLimit : 8;

    if (!query) {
      const listResult = await listApprovedStudentDocuments({ category });
      res.status(200).json({
        ...listResult,
        results: [],
      });
      return;
    }

    if (isPineconeConfigured()) {
      const hits = await searchPineconeChunks({
        queryText: query,
        topK: limit,
        studentCourse: req.sessionUser?.course,
        studentSemester: req.sessionUser?.semester,
        category,
        subjectCode,
        includeAdminOnly: false,
      });

      res.status(200).json({
        retrievalMethod: 'pinecone_integrated',
        query,
        results: hits.map((hit) => ({
          id: hit.id,
          documentId: hit.documentId,
          title: hit.title,
          fileName: hit.fileName,
          category: hit.category,
          courseCode: hit.courseCode,
          semesterNumber: hit.semesterNumber,
          subjectCode: hit.subjectCode,
          pageNumber: hit.pageNumber,
          sectionTitle: hit.sectionTitle,
          excerpt: hit.chunkText,
          score: Number(hit.score.toFixed(4)),
          uploadedAt: hit.uploadedAt,
        })),
      });
      return;
    }

    const fallback = await listApprovedStudentDocuments({ category, query });
    res.status(200).json({
      retrievalMethod: fallback.retrievalMethod,
      query,
      results: fallback.documents.map((doc) => ({
        id: doc.id,
        documentId: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        category: doc.category,
        courseCode: doc.courseCode,
        semesterNumber: doc.semesterNumber,
        subjectCode: doc.subjectCode,
        score: 0,
        uploadedAt: doc.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
}
