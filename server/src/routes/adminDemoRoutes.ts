import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAdminSession } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import {
  getDemoDataCounts,
  seedDemoAcademicData,
  seedDemoStudentAccounts,
} from '../services/demo/academicDemoStore.ts';
import { DEMO_DATA_DISCLAIMER, DEMO_DATA_LABEL } from '../services/demo/demoAcademicData.ts';

const adminDemoRouter = Router();

const demoSeedLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 10,
  message: 'Too many demo seed requests. Please wait a minute.',
});

adminDemoRouter.use('/admin/demo', requireAdminSession);

adminDemoRouter.get('/admin/demo/status', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const counts = await getDemoDataCounts();
    res.status(200).json({
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
      ...counts,
    });
  } catch (err) {
    next(err);
  }
});

adminDemoRouter.post(
  '/admin/demo/seed',
  demoSeedLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const academic = await seedDemoAcademicData();
      const rawPassword =
        typeof req.body?.demoStudentPassword === 'string'
          ? req.body.demoStudentPassword.trim()
          : '';
      const resetExistingDemoPasswords = req.body?.resetExistingDemoPasswords === true;

      let accounts = null;
      if (rawPassword) {
        accounts = await seedDemoStudentAccounts({
          password: rawPassword,
          resetExistingDemoPasswords,
        });
      }

      const totals = await getDemoDataCounts();
      res.status(200).json({
        ok: true,
        demoLabel: DEMO_DATA_LABEL,
        disclaimer: DEMO_DATA_DISCLAIMER,
        academic,
        accounts,
        totals,
      });
    } catch (err) {
      next(err);
    }
  },
);

export default adminDemoRouter;
