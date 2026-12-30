import { Router } from 'express';
import {
  demoLoginController,
  forgotPasswordController,
  getCurrentAuthUser,
  getDemoAccountsController,
  loginController,
  logoutController,
  resetPasswordController,
  signupController,
} from '../controllers/authController.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';

const authLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  message: 'Too many authentication attempts. Please wait a minute and try again.',
});

const resetLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 8,
  message: 'Too many password reset requests. Please wait a few minutes and try again.',
});

const authRouter = Router();

authRouter.get('/auth/me', getCurrentAuthUser);
authRouter.get('/auth/demo-accounts', getDemoAccountsController);
authRouter.post('/auth/demo-login', authLimiter, demoLoginController);
authRouter.post('/auth/signup', authLimiter, signupController);
authRouter.post('/auth/login', authLimiter, loginController);
authRouter.post('/auth/logout', logoutController);
authRouter.post('/auth/forgot-password', resetLimiter, forgotPasswordController);
authRouter.post('/auth/reset-password', resetLimiter, resetPasswordController);

export default authRouter;
