import { Router } from 'express';
import multer from 'multer';
import { analyzeNoticeController } from '../controllers/scannerController.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { requireSession } from '../middleware/session.ts';
import { MAX_NOTICE_IMAGE_BYTES } from '../validators/noticeValidator.ts';

const imageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_NOTICE_IMAGE_BYTES,
    files: 1,
  },
});

const scannerRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  message: 'Too many notice scan requests. Please wait a moment and try again.',
});

const scannerRouter = Router();

scannerRouter.post(
  '/scanner/analyze',
  requireSession,
  scannerRateLimiter,
  imageUploadMiddleware.single('image'),
  analyzeNoticeController,
);

export default scannerRouter;
