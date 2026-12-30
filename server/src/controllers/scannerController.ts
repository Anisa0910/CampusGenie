import type { NextFunction, Response } from 'express';
import { AppError } from '../middleware/errorHandler.ts';
import type { AuthenticatedRequest } from '../middleware/session.ts';
import { analyzeNoticeImageBuffer } from '../services/scanner/noticeScannerService.ts';
import {
  validateNoticeLanguage,
  validateUploadedNoticeImage,
} from '../validators/noticeValidator.ts';

export async function analyzeNoticeController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.sessionUser?.id) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const { mimeType, buffer } = validateUploadedNoticeImage(req.file);
    const body = req.body as Record<string, unknown> | undefined;
    const language = validateNoticeLanguage(body?.language);

    const result = await analyzeNoticeImageBuffer({
      buffer,
      mimeType,
      language,
    });

    res.status(200).json({ analysis: result });
  } catch (error) {
    next(error);
  }
}
