import { Router } from 'express';
import {
  getAdminEvents,
  patchAdminEvent,
  postAdminEvent,
  removeAdminEvent,
} from '../controllers/eventController.ts';
import { requireAdminSession } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';

const adminEventRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  message: 'Too many admin event requests. Please wait a moment.',
});

const adminEventRouter = Router();

adminEventRouter.get('/admin/events', requireAdminSession, getAdminEvents);
adminEventRouter.post('/admin/events', requireAdminSession, adminEventRateLimiter, postAdminEvent);
adminEventRouter.patch('/admin/events/:id', requireAdminSession, adminEventRateLimiter, patchAdminEvent);
adminEventRouter.delete('/admin/events/:id', requireAdminSession, adminEventRateLimiter, removeAdminEvent);

export default adminEventRouter;
