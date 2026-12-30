import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.ts';
import {
  clearAdminSessionCookie,
  extractAdminUser,
  getAdminAuthStatus,
  setAdminSessionCookie,
  setupFirstRunAdmin,
  verifyAdminPasscode,
  type AdminAuthenticatedRequest,
} from '../middleware/adminAuth.ts';
import { verifyCsrfHeaderOrOrigin } from '../middleware/session.ts';
import type { AdminRequestStatus } from '../models/types.ts';
import {
  approveAdminRequest,
  createAdminRequest,
  listAdminAccounts,
  listAdminRequests,
  rejectAdminRequest,
  verifyApprovedAdminCredentials,
} from '../services/auth/adminAccountStore.ts';
import {
  validateAdminEmailLoginInput,
  validateAdminRejectInput,
  validateAdminRequestInput,
} from '../validators/authValidator.ts';

function assertCsrf(req: Request): void {
  if (!verifyCsrfHeaderOrOrigin(req)) {
    throw new AppError('Request origin validation failed.', 403, 'CSRF_FORBIDDEN');
  }
}

export async function getAdminStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const admin = extractAdminUser(req);
    const configStatus = await getAdminAuthStatus();
    res.status(200).json({
      authenticated: Boolean(admin),
      adminId: admin?.id ?? null,
      isSuperAdmin: Boolean(admin?.isSuperAdmin),
      email: admin?.email ?? null,
      fullName: admin?.fullName ?? null,
      envConfigured: configStatus.envConfigured,
      needsSetup: configStatus.needsSetup,
    });
  } catch (error) {
    next(error);
  }
}

export async function setupAdminAccount(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);

    const body = req.body as Record<string, unknown> | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
    await setupFirstRunAdmin(passcode);
    setAdminSessionCookie(res, req, 'admin-primary', {
      isSuperAdmin: true,
      fullName: 'Super Administrator',
    });

    res.status(201).json({
      authenticated: true,
      adminId: 'admin-primary',
      isSuperAdmin: true,
      fullName: 'Super Administrator',
      needsSetup: false,
    });
  } catch (error) {
    next(error);
  }
}

export async function loginAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);

    const body = req.body as Record<string, unknown> | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
    const status = await getAdminAuthStatus();

    if (status.needsSetup) {
      throw new AppError(
        'Super Admin account has not been initialized yet. Complete first-run setup first.',
        409,
        'ADMIN_SETUP_REQUIRED',
      );
    }

    const valid = await verifyAdminPasscode(passcode);
    if (!valid) {
      throw new AppError('Invalid administrator password.', 401, 'INVALID_CREDENTIALS');
    }

    setAdminSessionCookie(res, req, 'admin-primary', {
      isSuperAdmin: true,
      fullName: 'Super Administrator',
    });
    res.status(200).json({
      authenticated: true,
      adminId: 'admin-primary',
      isSuperAdmin: true,
      fullName: 'Super Administrator',
      needsSetup: false,
    });
  } catch (error) {
    next(error);
  }
}

export async function loginApprovedAdminController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    const input = validateAdminEmailLoginInput(req.body);
    const result = await verifyApprovedAdminCredentials(input.email, input.password);

    if (result.status === 'pending') {
      throw new AppError(
        'Your administrator request is still pending Super Admin approval.',
        403,
        'ADMIN_REQUEST_PENDING',
      );
    }
    if (result.status === 'rejected') {
      throw new AppError(
        'Your administrator access request was rejected by a Super Admin.',
        403,
        'ADMIN_REQUEST_REJECTED',
      );
    }
    if (result.status === 'disabled') {
      throw new AppError(
        'This administrator account has been disabled.',
        403,
        'ADMIN_ACCOUNT_DISABLED',
      );
    }
    if (result.status !== 'ok') {
      throw new AppError('Invalid email address or password.', 401, 'INVALID_CREDENTIALS');
    }

    setAdminSessionCookie(res, req, result.account.id, {
      isSuperAdmin: result.account.isSuperAdmin,
      email: result.account.email,
      fullName: result.account.fullName,
    });

    res.status(200).json({
      authenticated: true,
      adminId: result.account.id,
      isSuperAdmin: result.account.isSuperAdmin,
      email: result.account.email,
      fullName: result.account.fullName,
      needsSetup: false,
    });
  } catch (error) {
    next(error);
  }
}

export async function requestAdminAccountController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);
    const input = validateAdminRequestInput(req.body);
    const { request, storageMode } = await createAdminRequest(input);

    res.status(201).json({
      submitted: true,
      message:
        'Your administrator account request has been submitted and is pending approval from an authorized Super Admin.',
      request,
      storageMode,
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminRequestsController(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const status: AdminRequestStatus | undefined =
      rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected'
        ? rawStatus
        : undefined;
    const result = await listAdminRequests(status);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function listAdminAccountsController(
  _req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await listAdminAccounts();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function approveAdminRequestController(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const requestId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!requestId) {
      throw new AppError('Invalid request ID.', 400, 'INVALID_REQUEST_ID');
    }
    const reviewedBy = req.adminUser?.id ?? 'admin-primary';
    const result = await approveAdminRequest(requestId, reviewedBy);
    res.status(200).json({
      approved: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

export async function rejectAdminRequestController(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const requestId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!requestId) {
      throw new AppError('Invalid request ID.', 400, 'INVALID_REQUEST_ID');
    }
    const { reason } = validateAdminRejectInput(req.body);
    const reviewedBy = req.adminUser?.id ?? 'admin-primary';
    const result = await rejectAdminRequest(requestId, reviewedBy, reason);
    res.status(200).json({
      rejected: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

export function logoutAdmin(req: Request, res: Response, next: NextFunction): void {
  try {
    assertCsrf(req);
    clearAdminSessionCookie(res, req);
    res.status(200).json({ authenticated: false });
  } catch (error) {
    next(error);
  }
}

export async function loginDemoAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    assertCsrf(req);

    // Demo admin gets a preview session only — never claims primary Super Admin
    // and cannot approve/reject real administrator account requests.
    setAdminSessionCookie(res, req, 'admin-demo', {
      isSuperAdmin: false,
      fullName: 'Demo Administrator',
    });
    const status = await getAdminAuthStatus();
    res.status(200).json({
      authenticated: true,
      adminId: 'admin-demo',
      isSuperAdmin: false,
      fullName: 'Demo Administrator',
      needsSetup: status.needsSetup,
    });
  } catch (error) {
    next(error);
  }
}


