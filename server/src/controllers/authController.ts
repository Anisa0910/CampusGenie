import type { NextFunction, Request, Response } from 'express';
import { getServerConfig, isDemoMode } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  clearSessionCookie,
  extractSessionUser,
  setSessionCookie,
  verifyCsrfHeaderOrOrigin,
} from '../middleware/session.ts';
import {
  consumeResetTokenAndUpdatePassword,
  createStudentUser,
  findOrCreateDemoStudentUser,
  findUserByEmail,
  issuePasswordResetToken,
  recordUserLogin,
  toPublicUserProfile,
  verifyPassword,
} from '../services/auth/userStore.ts';
import type { UserDocument } from '../models/types.ts';
import { ensureDemoLoginAccount } from '../services/demo/academicDemoStore.ts';
import { DEMO_LOGIN_PROFILES } from '../services/demo/demoAcademicData.ts';
import {
  validateDemoLoginInput,
  validateForgotPasswordInput,
  validateLoginInput,
  validateResetPasswordInput,
  validateSignupInput,
} from '../validators/authValidator.ts';

export { isDemoMode };
const isDemoLoginEnabled = isDemoMode;

function assertCsrf(req: Request): void {
  if (!verifyCsrfHeaderOrOrigin(req)) {
    throw new AppError('Request origin validation failed.', 403, 'CSRF_FORBIDDEN');
  }
}

export async function getCurrentAuthUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await extractSessionUser(req);
    if (!user) {
      res.status(200).json({ authenticated: false, user: null });
      return;
    }
    res.status(200).json({ authenticated: true, user });
  } catch (error) {
    next(error);
  }
}

export async function signupController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    const input = validateSignupInput(req.body);
    const { user, storageMode } = await createStudentUser({
      fullName: input.fullName,
      email: input.email,
      studentId: input.studentId,
      password: input.password,
      course: input.course,
      semester: input.semester,
      isDemoAccount: false,
    });

    setSessionCookie(res, req, user._id, user.tokenVersion, false);

    res.status(201).json({
      authenticated: true,
      user: toPublicUserProfile(user),
      storageMode,
    });
  } catch (error) {
    next(error);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    const input = validateLoginInput(req.body);
    let user = await findUserByEmail(input.email);

    if (isDemoMode()) {
      if (!user) {
        // Automatically create a temporary demo student account for any entered valid email
        const provisioned = await findOrCreateDemoStudentUser(input.email, input.password);
        user = provisioned.user;
      } else {
        // Prevent student login bypass from accessing non-student roles
        if (user.role !== 'student') {
          throw new AppError(
            'This account cannot be accessed via student login.',
            403,
            'UNAUTHORIZED_ROLE',
          );
        }
        // In Demo Mode, accept any non-empty password if the password field exists
      }
    } else {
      // Production mode / strict authentication
      if (!user || !verifyPassword(input.password, user.passwordSalt, user.passwordHash)) {
        throw new AppError(
          'Invalid email address or password. Please try again.',
          401,
          'INVALID_CREDENTIALS',
        );
      }
      if (user.role !== 'student') {
        throw new AppError(
          'This account cannot be accessed via student login.',
          403,
          'UNAUTHORIZED_ROLE',
        );
      }
    }

    await recordUserLogin(user._id);
    setSessionCookie(res, req, user._id, user.tokenVersion, input.rememberMe);

    res.status(200).json({
      authenticated: true,
      user: toPublicUserProfile(user),
    });
  } catch (error) {
    next(error);
  }
}

export function getDemoAccountsController(_req: Request, res: Response): void {
  if (!isDemoLoginEnabled()) {
    res.status(200).json({ enabled: false, accounts: [] });
    return;
  }

  res.status(200).json({
    enabled: true,
    accounts: DEMO_LOGIN_PROFILES.map((profile) => ({
      id: profile.id,
      fullName: profile.fullName,
      course: profile.course,
      semester: profile.semester,
      isDemo: true,
    })),
  });
}

export async function demoLoginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    if (!isDemoLoginEnabled()) {
      throw new AppError(
        'Demo login is currently disabled.',
        403,
        'DEMO_LOGIN_DISABLED',
      );
    }

    const { profileId, email } = validateDemoLoginInput(req.body);

    let user: UserDocument;
    if (email) {
      const provisioned = await findOrCreateDemoStudentUser(email);
      user = provisioned.user;
    } else if (profileId) {
      user = await ensureDemoLoginAccount(profileId);
    } else {
      throw new AppError(
        'Please select a valid demo student profile or provide an email address.',
        400,
        'INVALID_REQUEST',
      );
    }

    if (user.role !== 'student') {
      throw new AppError(
        'This profile cannot be accessed via demo login.',
        403,
        'DEMO_LOGIN_BLOCKED',
      );
    }

    await recordUserLogin(user._id);
    // Demo sessions always use the standard non-remember-me session duration
    setSessionCookie(res, req, user._id, user.tokenVersion, false);

    res.status(200).json({
      authenticated: true,
      user: toPublicUserProfile(user),
    });
  } catch (error) {
    next(error);
  }
}

export function logoutController(req: Request, res: Response, next: NextFunction): void {
  try {
    assertCsrf(req);
    clearSessionCookie(res, req);
    res.status(200).json({ authenticated: false, loggedOut: true });
  } catch (error) {
    next(error);
  }
}

export async function forgotPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    const { email } = validateForgotPasswordInput(req.body);
    const result = await issuePasswordResetToken(email);
    const { nodeEnv } = getServerConfig();
    const emailServiceConfigured = Boolean(process.env.SMTP_HOST?.trim());

    // Always return the same generic message to prevent email enumeration
    const responsePayload: Record<string, unknown> = {
      ok: true,
      message:
        'If an account exists for that email address, a password reset verification code has been generated.',
      emailDeliveryConfigured: emailServiceConfigured,
    };

    // Only expose a preview single-use verification code in non-production preview when SMTP is unset
    if (result.issued && result.rawToken && nodeEnv !== 'production' && !emailServiceConfigured) {
      responsePayload.previewVerificationCode = result.rawToken;
      responsePayload.previewNotice =
        'Email delivery is not configured in this development preview, so your single-use verification code (valid for 15 minutes) is displayed below for testing.';
    }

    res.status(200).json(responsePayload);
  } catch (error) {
    next(error);
  }
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    const input = validateResetPasswordInput(req.body);
    await consumeResetTokenAndUpdatePassword({
      email: input.email,
      token: input.token,
      newPassword: input.newPassword,
    });
    clearSessionCookie(res, req);

    res.status(200).json({
      ok: true,
      message: 'Your password has been updated. Please log in with your new password.',
    });
  } catch (error) {
    next(error);
  }
}
