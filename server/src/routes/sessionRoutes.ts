import { Router } from 'express';
import { clearSession, getSession } from '../controllers/sessionController.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';

const sessionLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  message: 'Too many session requests. Please wait a moment.',
});

const sessionRouter = Router();

sessionRouter.get('/session', getSession);
sessionRouter.post('/session/clear', sessionLimiter, clearSession);

export default sessionRouter;
