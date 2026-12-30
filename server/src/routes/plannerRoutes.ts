import { Router } from 'express';
import {
  getStudyPlan,
  listStudyPlans,
  postGenerateStudyPlan,
  postSaveStudyPlan,
  putUpdateStudyPlan,
  removeStudyPlan,
} from '../controllers/plannerController.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { requireSession } from '../middleware/session.ts';

const plannerRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  message: 'Too many study plan generation requests. Please wait a moment.',
});

const plannerRouter = Router();

plannerRouter.post('/planner/generate', requireSession, plannerRateLimiter, postGenerateStudyPlan);
plannerRouter.get('/planner/plans', requireSession, listStudyPlans);
plannerRouter.get('/planner/plans/:id', requireSession, getStudyPlan);
plannerRouter.post('/planner/plans', requireSession, postSaveStudyPlan);
plannerRouter.put('/planner/plans/:id', requireSession, putUpdateStudyPlan);
plannerRouter.delete('/planner/plans/:id', requireSession, removeStudyPlan);

export default plannerRouter;
