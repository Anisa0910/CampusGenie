import { Router } from 'express';
import {
  approveAdminRequestController,
  getAdminStatus,
  listAdminAccountsController,
  listAdminRequestsController,
  loginAdmin,
  loginApprovedAdminController,
  loginDemoAdmin,
  logoutAdmin,
  rejectAdminRequestController,
  requestAdminAccountController,
  setupAdminAccount,
} from '../controllers/adminAuthController.ts';
import { requireSuperAdminSession } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';

const adminAuthLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  message: 'Too many administrator authentication attempts. Please wait a moment.',
});

const adminAuthRouter = Router();

adminAuthRouter.get('/admin/auth/status', getAdminStatus);
adminAuthRouter.post('/admin/auth/setup', adminAuthLimiter, setupAdminAccount);
adminAuthRouter.post('/admin/auth/login', adminAuthLimiter, loginAdmin);
adminAuthRouter.post('/admin/auth/login-account', adminAuthLimiter, loginApprovedAdminController);
adminAuthRouter.post('/admin/auth/request', adminAuthLimiter, requestAdminAccountController);
adminAuthRouter.post('/admin/auth/demo-login', adminAuthLimiter, loginDemoAdmin);
adminAuthRouter.post('/admin/auth/logout', logoutAdmin);

// Super Admin–only account & request management endpoints
adminAuthRouter.get('/admin/requests', requireSuperAdminSession, listAdminRequestsController);
adminAuthRouter.get('/admin/accounts', requireSuperAdminSession, listAdminAccountsController);
adminAuthRouter.post(
  '/admin/requests/:id/approve',
  requireSuperAdminSession,
  approveAdminRequestController,
);
adminAuthRouter.post(
  '/admin/requests/:id/reject',
  requireSuperAdminSession,
  rejectAdminRequestController,
);

export default adminAuthRouter;

