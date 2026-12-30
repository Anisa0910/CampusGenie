import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { tryConnectToDatabase } from '../config/database.ts';
import { getServerConfig } from '../config/env.ts';
import { COLLECTIONS } from '../models/types.ts';
import { AppError } from './errorHandler.ts';
import { verifyCsrfHeaderOrOrigin } from './session.ts';

export const ADMIN_COOKIE_NAME = 'cg_admin_session';
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface AdminCredentialRecord {
  _id: string;
  salt: string;
  hash: string;
  createdAt: Date;
}

interface AdminTokenPayload {
  role: 'admin';
  adminId: string;
  isSuperAdmin?: boolean;
  email?: string;
  fullName?: string;
  exp: number;
}

export interface AdminSessionUser {
  id: string;
  role: 'admin';
  isSuperAdmin: boolean;
  email?: string;
  fullName?: string;
}

export interface AdminAuthenticatedRequest extends Request {
  adminUser?: AdminSessionUser;
}

let inMemoryAdminHash: AdminCredentialRecord | null = null;

function hashPasscode(passcode: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function timingSafeHexCompare(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

async function getClaimedAdminRecord(): Promise<AdminCredentialRecord | null> {
  const db = await tryConnectToDatabase();
  if (db) {
    const doc = await db
      .collection<AdminCredentialRecord>(COLLECTIONS.adminConfig)
      .findOne({ _id: 'primary_admin' });
    if (doc) {
      return doc;
    }
  }
  return inMemoryAdminHash;
}

async function saveClaimedAdminRecord(record: AdminCredentialRecord): Promise<boolean> {
  const db = await tryConnectToDatabase();
  if (db) {
    try {
      await db.collection<AdminCredentialRecord>(COLLECTIONS.adminConfig).insertOne(record);
      return true;
    } catch {
      return false;
    }
  }
  if (inMemoryAdminHash) {
    return false;
  }
  inMemoryAdminHash = record;
  return true;
}

export async function getAdminAuthStatus(): Promise<{
  envConfigured: boolean;
  needsSetup: boolean;
}> {
  const { adminPasscode } = getServerConfig();
  if (adminPasscode) {
    return { envConfigured: true, needsSetup: false };
  }
  const claimed = await getClaimedAdminRecord();
  return { envConfigured: false, needsSetup: !claimed };
}

export async function setupFirstRunAdmin(passcode: string): Promise<void> {
  const { adminPasscode } = getServerConfig();
  if (adminPasscode) {
    throw new AppError(
      'Administrator passcode is already configured via server environment.',
      409,
      'ADMIN_ALREADY_CONFIGURED',
    );
  }

  const trimmed = passcode.trim();
  if (trimmed.length < 8 || trimmed.length > 128) {
    throw new AppError(
      'Administrator password must be between 8 and 128 characters.',
      400,
      'INVALID_ADMIN_PASSWORD',
    );
  }

  const existing = await getClaimedAdminRecord();
  if (existing) {
    throw new AppError(
      'Administrator account has already been initialized.',
      409,
      'ADMIN_ALREADY_CLAIMED',
    );
  }

  const { salt, hash } = hashPasscode(trimmed);
  const created = await saveClaimedAdminRecord({
    _id: 'primary_admin',
    salt,
    hash,
    createdAt: new Date(),
  });

  if (!created) {
    throw new AppError(
      'Administrator account has already been initialized.',
      409,
      'ADMIN_ALREADY_CLAIMED',
    );
  }
}

export async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  const { adminPasscode } = getServerConfig();
  const candidate = passcode.trim();
  if (!candidate) {
    return false;
  }

  // Configured env secret always overrides any claimed fallback hash
  if (adminPasscode) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(adminPasscode).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const claimed = await getClaimedAdminRecord();
  if (!claimed) {
    return false;
  }
  const { hash } = hashPasscode(candidate, claimed.salt);
  return timingSafeHexCompare(hash, claimed.hash);
}

function signAdminToken(encoded: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`admin:${encoded}`).digest('base64url');
}

function createAdminToken(options: {
  adminId: string;
  isSuperAdmin: boolean;
  email?: string;
  fullName?: string;
}): string {
  const { sessionSecret } = getServerConfig();
  const payload: AdminTokenPayload = {
    role: 'admin',
    adminId: options.adminId,
    isSuperAdmin: options.isSuperAdmin,
    ...(options.email ? { email: options.email } : {}),
    ...(options.fullName ? { fullName: options.fullName } : {}),
    exp: Date.now() + ADMIN_SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signAdminToken(encoded, sessionSecret);
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): AdminSessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const { sessionSecret } = getServerConfig();
  const expectedSig = signAdminToken(encoded, sessionSecret);
  const aBuf = Buffer.from(providedSig, 'utf8');
  const bBuf = Buffer.from(expectedSig, 'utf8');
  if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (
      payload.role !== 'admin' ||
      typeof payload.adminId !== 'string' ||
      typeof payload.exp !== 'number' ||
      Date.now() > payload.exp
    ) {
      return null;
    }
    const isSuperAdmin =
      typeof payload.isSuperAdmin === 'boolean'
        ? payload.isSuperAdmin
        : payload.adminId === 'admin-primary';
    return {
      id: payload.adminId,
      role: 'admin',
      isSuperAdmin,
      ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
      ...(typeof payload.fullName === 'string' ? { fullName: payload.fullName } : {}),
    };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) {
      continue;
    }
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) {
      try {
        out[name] = decodeURIComponent(val);
      } catch {
        out[name] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) {
    return true;
  }
  const proto = req.header('x-forwarded-proto');
  return typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https';
}

export function setAdminSessionCookie(
  res: Response,
  req: Request,
  adminId: string,
  meta?: { isSuperAdmin?: boolean; email?: string; fullName?: string },
): void {
  const token = createAdminToken({
    adminId,
    isSuperAdmin: meta?.isSuperAdmin ?? adminId === 'admin-primary',
    email: meta?.email,
    fullName: meta?.fullName,
  });
  const https = isHttpsRequest(req);
  const maxAgeSeconds = Math.floor(ADMIN_SESSION_TTL_MS / 1000);
  const attrs = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    attrs.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearAdminSessionCookie(res: Response, req: Request): void {
  const https = isHttpsRequest(req);
  const attrs = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    attrs.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function extractAdminUser(req: Request): AdminSessionUser | null {
  const cookies = parseCookies(req.header('cookie'));
  const token = cookies[ADMIN_COOKIE_NAME];
  if (!token) {
    return null;
  }
  return verifyAdminToken(token);
}

export function requireAdminSession(
  req: AdminAuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const admin = extractAdminUser(req);
  if (!admin) {
    next(
      new AppError(
        'Administrator authorization required. Please sign in as an administrator.',
        401,
        'ADMIN_UNAUTHORIZED',
      ),
    );
    return;
  }

  if (!verifyCsrfHeaderOrOrigin(req)) {
    next(new AppError('Request origin validation failed.', 403, 'CSRF_FORBIDDEN'));
    return;
  }

  req.adminUser = admin;
  next();
}

export function requireSuperAdminSession(
  req: AdminAuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const admin = extractAdminUser(req);
  if (!admin) {
    next(
      new AppError(
        'Administrator authorization required. Please sign in as a Super Admin.',
        401,
        'ADMIN_UNAUTHORIZED',
      ),
    );
    return;
  }

  if (!verifyCsrfHeaderOrOrigin(req)) {
    next(new AppError('Request origin validation failed.', 403, 'CSRF_FORBIDDEN'));
    return;
  }

  if (!admin.isSuperAdmin) {
    next(
      new AppError(
        'Super Admin privileges are required to manage administrator accounts and requests.',
        403,
        'SUPER_ADMIN_REQUIRED',
      ),
    );
    return;
  }

  req.adminUser = admin;
  next();
}
