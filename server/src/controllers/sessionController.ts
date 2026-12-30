import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.ts';
import {
  clearSessionCookie,
  extractSessionUser,
  verifyCsrfHeaderOrOrigin,
} from '../middleware/session.ts';

export async function getSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await extractSessionUser(req);
    res.status(200).json({
      authenticated: Boolean(user),
      user,
    });
  } catch (error) {
    next(error);
  }
}

export function clearSession(req: Request, res: Response, next: NextFunction): void {
  try {
    if (!verifyCsrfHeaderOrOrigin(req)) {
      throw new AppError('Request origin validation failed.', 403, 'CSRF_FORBIDDEN');
    }

    clearSessionCookie(res, req);
    res.status(200).json({ cleared: true });
  } catch (error) {
    next(error);
  }
}
