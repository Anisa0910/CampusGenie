import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getServerConfig } from '../config/env.ts';
import type { StudentCourse, StudentSemester } from '../models/types.ts';
import { findUserById, toPublicUserProfile } from '../services/auth/userStore.ts';
import { AppError } from './errorHandler.ts';

export interface SessionUser {
  id: string;
  fullName: string;
  label: string;
  email: string;
  studentId?: string;
  course: StudentCourse;
  semester: StudentSemester;
  role: 'student';
  isDemoAccount: boolean;
  createdAt: string;
}

export const SESSION_COOKIE_NAME = 'cg_session';
const SESSION_TTL_SHORT_MS = 24 * 60 * 60 * 1000; // 24 hours
const SESSION_TTL_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface SessionPayload {
  uid: string;
  tv: number;
  exp: number;
  rm?: boolean;
}

export interface AuthenticatedRequest extends Request {
  sessionUser?: SessionUser;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function createSignedSessionToken(
  userId: string,
  tokenVersion: number,
  rememberMe = false,
): { token: string; maxAgeMs: number } {
  const { sessionSecret } = getServerConfig();
  const maxAgeMs = rememberMe ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_SHORT_MS;
  const payload: SessionPayload = {
    uid: userId,
    tv: tokenVersion,
    exp: Date.now() + maxAgeMs,
    rm: rememberMe,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encoded, sessionSecret);
  return { token: `${encoded}.${signature}`, maxAgeMs };
}

function decodeAndVerifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const { sessionSecret } = getServerConfig();
  const expectedSig = signPayload(encoded, sessionSecret);

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !decoded ||
      typeof decoded.uid !== 'string' ||
      typeof decoded.tv !== 'number' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (name) {
      try {
        cookies[name] = decodeURIComponent(val);
      } catch {
        cookies[name] = val;
      }
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) {
    return true;
  }
  const forwardedProto = req.header('x-forwarded-proto');
  return typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
}

export function setSessionCookie(
  res: Response,
  req: Request,
  userId: string,
  tokenVersion: number,
  rememberMe = false,
): void {
  const { token, maxAgeMs } = createSignedSessionToken(userId, tokenVersion, rememberMe);
  const https = isHttpsRequest(req);
  const maxAgeSeconds = Math.floor(maxAgeMs / 1000);

  const attributes = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];

  if (https) {
    attributes.push('Secure', 'Partitioned');
  }

  res.append('Set-Cookie', attributes.join('; '));
}

export function clearSessionCookie(res: Response, req: Request): void {
  const https = isHttpsRequest(req);
  const attributes = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    attributes.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', attributes.join('; '));
}

export function verifyCsrfHeaderOrOrigin(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }

  if (req.header('x-requested-with') === 'CampusGenie') {
    return true;
  }

  const origin = req.header('origin');
  const host = req.header('x-forwarded-host') || req.header('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }

  return false;
}

export async function extractSessionUser(req: Request): Promise<SessionUser | null> {
  const cookies = parseCookies(req.header('cookie'));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) {
    return null;
  }

  const payload = decodeAndVerifyToken(token);
  if (!payload) {
    return null;
  }

  const userDoc = await findUserById(payload.uid);
  if (!userDoc) {
    return null;
  }

  // Enforce server-side session revocation whenever password resets bump tokenVersion
  if (userDoc.tokenVersion !== payload.tv) {
    return null;
  }

  return toPublicUserProfile(userDoc);
}

export function requireSession(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  void (async () => {
    try {
      const user = await extractSessionUser(req);
      if (!user) {
        next(
          new AppError(
            'Authentication required. Please log in to continue.',
            401,
            'UNAUTHORIZED',
          ),
        );
        return;
      }

      if (!verifyCsrfHeaderOrOrigin(req)) {
        next(new AppError('Request origin validation failed.', 403, 'CSRF_FORBIDDEN'));
        return;
      }

      req.sessionUser = user;
      next();
    } catch (error) {
      next(error);
    }
  })();
}
