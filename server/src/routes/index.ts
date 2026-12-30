import { Router } from 'express';
import { apiNotFoundHandler } from '../middleware/errorHandler.ts';
import academicRouter from './academicRoutes.ts';
import adminAuthRouter from './adminAuthRoutes.ts';
import adminDemoRouter from './adminDemoRoutes.ts';
import adminDocumentRouter from './adminDocumentRoutes.ts';
import adminEventRouter from './adminEventRoutes.ts';
import adminPlatformRouter from './adminPlatformRoutes.ts';
import authRouter from './authRoutes.ts';
import chatRouter from './chatRoutes.ts';
import eventRouter from './eventRoutes.ts';
import healthRouter from './healthRoutes.ts';
import knowledgeRouter from './knowledgeRoutes.ts';
import plannerRouter from './plannerRoutes.ts';
import scannerRouter from './scannerRoutes.ts';
import sessionRouter from './sessionRoutes.ts';

const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(authRouter);
apiRouter.use(sessionRouter);
apiRouter.use(academicRouter);
apiRouter.use(chatRouter);
apiRouter.use(knowledgeRouter);
apiRouter.use(plannerRouter);
apiRouter.use(eventRouter);
apiRouter.use(scannerRouter);
apiRouter.use(adminAuthRouter);
apiRouter.use(adminDemoRouter);
apiRouter.use(adminDocumentRouter);
apiRouter.use(adminEventRouter);
apiRouter.use(adminPlatformRouter);
apiRouter.use(apiNotFoundHandler);

export default apiRouter;
