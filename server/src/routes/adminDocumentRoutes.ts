import { Router } from 'express';
import multer from 'multer';
import {
  deleteAdminDocument,
  getAdminDocuments,
  retryAdminDocument,
  updateAdminDocument,
  uploadAdminDocument,
} from '../controllers/adminDocumentController.ts';
import { requireAdminSession } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { MAX_DOCUMENT_BYTES } from '../validators/documentValidator.ts';

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_BYTES,
    files: 1,
  },
});

const uploadRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: 'Too many document upload requests. Please wait a moment.',
});

const adminDocumentRouter = Router();

adminDocumentRouter.get('/admin/documents', requireAdminSession, getAdminDocuments);
adminDocumentRouter.post(
  '/admin/documents',
  requireAdminSession,
  uploadRateLimiter,
  uploadMiddleware.single('file'),
  uploadAdminDocument,
);
adminDocumentRouter.patch('/admin/documents/:id', requireAdminSession, updateAdminDocument);
adminDocumentRouter.post('/admin/documents/:id/retry', requireAdminSession, uploadRateLimiter, retryAdminDocument);
adminDocumentRouter.delete('/admin/documents/:id', requireAdminSession, deleteAdminDocument);

export default adminDocumentRouter;
