import { Router } from 'express';
import { getHealth } from '../controllers/healthController.ts';

const healthRouter = Router();

healthRouter.get('/health', getHealth);

export default healthRouter;
