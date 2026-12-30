import { Router } from 'express';
import {
  getPublicEventDetail,
  getPublicEvents,
} from '../controllers/eventController.ts';
import { requireSession } from '../middleware/session.ts';

const eventRouter = Router();

eventRouter.get('/events', requireSession, getPublicEvents);
eventRouter.get('/events/:id', requireSession, getPublicEventDetail);

export default eventRouter;
