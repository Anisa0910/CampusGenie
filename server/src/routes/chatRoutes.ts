import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  getConversation,
  listConversations,
  postChatMessage,
  removeConversation,
  renameConversation,
} from '../controllers/chatController.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { chatRateLimiter } from '../middleware/rateLimit.ts';
import { requireSession } from '../middleware/session.ts';
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
} from '../validators/attachmentValidator.ts';

const chatAttachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ATTACHMENT_BYTES,
    files: MAX_ATTACHMENTS_PER_MESSAGE,
  },
}).array('files', MAX_ATTACHMENTS_PER_MESSAGE);

function optionalChatMultipart(req: Request, res: Response, next: NextFunction): void {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }

  chatAttachmentUpload(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    const multerErr = err as { name?: string; code?: string };
    if (multerErr?.name === 'MulterError') {
      if (multerErr.code === 'LIMIT_FILE_SIZE') {
        next(new AppError('Each attached file must be 5 MB or smaller.', 400, 'FILE_TOO_LARGE'));
        return;
      }
      if (multerErr.code === 'LIMIT_FILE_COUNT') {
        next(
          new AppError(
            `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`,
            400,
            'TOO_MANY_FILES',
          ),
        );
        return;
      }
      next(new AppError('Invalid file attachment upload request.', 400, 'UPLOAD_ERROR'));
      return;
    }
    next(err);
  });
}

const chatRouter = Router();

chatRouter.post('/chat', requireSession, chatRateLimiter, optionalChatMultipart, postChatMessage);
chatRouter.get('/conversations', requireSession, listConversations);
chatRouter.get('/conversations/:id', requireSession, getConversation);
chatRouter.patch('/conversations/:id', requireSession, renameConversation);
chatRouter.delete('/conversations/:id', requireSession, removeConversation);

export default chatRouter;
