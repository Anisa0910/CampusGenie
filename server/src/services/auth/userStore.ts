import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { getServerConfig } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type PasswordResetTokenDocument,
  type StudentCourse,
  type StudentSemester,
  type UserDocument,
} from '../../models/types.ts';

export type AuthStorageMode = 'mongodb' | 'server_memory';

export interface PublicUserProfile {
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

const memoryUsersById = new Map<string, UserDocument>();
const memoryUserIdsByEmail = new Map<string, string>();
const memoryUserIdsByStudentId = new Map<string, string>();
const memoryResetTokens: PasswordResetTokenDocument[] = [];

let indexesEnsured = false;

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

async function getDbIfAvailable(): Promise<{ db: Db | null; mode: AuthStorageMode }> {
  const db = await tryConnectToDatabase();
  if (!db) {
    return { db: null, mode: 'server_memory' };
  }
  if (!indexesEnsured) {
    try {
      await Promise.all([
        db.collection<UserDocument>(COLLECTIONS.users).createIndex({ email: 1 }, { unique: true }),
        db
          .collection<UserDocument>(COLLECTIONS.users)
          .createIndex(
            { studentId: 1 },
            { unique: true, partialFilterExpression: { studentId: { $type: 'string' } } },
          ),
        db
          .collection<PasswordResetTokenDocument>(COLLECTIONS.passwordResetTokens)
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db
          .collection<PasswordResetTokenDocument>(COLLECTIONS.passwordResetTokens)
          .createIndex({ email: 1, tokenHash: 1 }),
      ]);
      indexesEnsured = true;
    } catch {
      return { db: null, mode: 'server_memory' };
    }
  }
  return { db, mode: 'mongodb' };
}

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, storedHashHex: string): boolean {
  const derivedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  const aBuf = Buffer.from(derivedHex, 'hex');
  const bBuf = Buffer.from(storedHashHex, 'hex');
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export function toPublicUserProfile(doc: UserDocument): PublicUserProfile {
  return {
    id: doc._id,
    fullName: doc.fullName,
    label: doc.fullName,
    email: doc.email,
    studentId: doc.studentId,
    course: doc.course,
    semester: doc.semester,
    role: 'student',
    isDemoAccount: Boolean(doc.isDemoAccount),
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function findUserByEmail(email: string): Promise<UserDocument | null> {
  const normalized = email.trim().toLowerCase();
  const { db } = await getDbIfAvailable();
  if (db) {
    const fromDb = await db.collection<UserDocument>(COLLECTIONS.users).findOne({ email: normalized });
    if (fromDb) {
      return fromDb;
    }
  }
  const id = memoryUserIdsByEmail.get(normalized);
  return id ? memoryUsersById.get(id) ?? null : null;
}

export async function findUserById(userId: string): Promise<UserDocument | null> {
  const { db } = await getDbIfAvailable();
  if (db) {
    const fromDb = await db.collection<UserDocument>(COLLECTIONS.users).findOne({ _id: userId });
    if (fromDb) {
      return fromDb;
    }
  }
  return memoryUsersById.get(userId) ?? null;
}

export async function createStudentUser(params: {
  fullName: string;
  email: string;
  studentId?: string;
  password: string;
  course: StudentCourse;
  semester: StudentSemester;
  isDemoAccount?: boolean;
}): Promise<{ user: UserDocument; storageMode: AuthStorageMode }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const normalizedStudentId = params.studentId?.trim().toUpperCase() || undefined;
  const { db, mode } = await getDbIfAvailable();

  const existingEmail = db
    ? await db.collection<UserDocument>(COLLECTIONS.users).findOne({ email: normalizedEmail })
    : memoryUserIdsByEmail.has(normalizedEmail)
      ? memoryUsersById.get(memoryUserIdsByEmail.get(normalizedEmail)!)
      : null;

  if (existingEmail) {
    throw new AppError(
      'An account with this email address is already registered. Please log in instead.',
      409,
      'EMAIL_EXISTS',
    );
  }

  if (normalizedStudentId) {
    const existingUsn = db
      ? await db
          .collection<UserDocument>(COLLECTIONS.users)
          .findOne({ studentId: normalizedStudentId })
      : memoryUserIdsByStudentId.has(normalizedStudentId)
        ? memoryUsersById.get(memoryUserIdsByStudentId.get(normalizedStudentId)!)
        : null;

    if (existingUsn) {
      throw new AppError(
        'An account with this Student ID / USN is already registered. Please log in instead.',
        409,
        'USN_EXISTS',
      );
    }
  }

  const now = new Date();
  const { salt, hash } = hashPassword(params.password);
  const doc: UserDocument = {
    _id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    fullName: params.fullName,
    email: normalizedEmail,
    ...(normalizedStudentId ? { studentId: normalizedStudentId } : {}),
    passwordHash: hash,
    passwordSalt: salt,
    course: params.course,
    semester: params.semester,
    role: 'student',
    isDemoAccount: Boolean(params.isDemoAccount),
    tokenVersion: 1,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  if (db) {
    try {
      await db.collection<UserDocument>(COLLECTIONS.users).insertOne(doc);
    } catch (err) {
      const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown> };
      if (mongoErr?.code === 11000) {
        if (mongoErr.keyPattern && 'studentId' in mongoErr.keyPattern) {
          throw new AppError(
            'An account with this Student ID / USN is already registered. Please log in instead.',
            409,
            'USN_EXISTS',
          );
        }
        throw new AppError(
          'An account with this email address is already registered. Please log in instead.',
          409,
          'EMAIL_EXISTS',
        );
      }
      throw err;
    }
  } else {
    memoryUsersById.set(doc._id, doc);
    memoryUserIdsByEmail.set(doc.email, doc._id);
    if (normalizedStudentId) {
      memoryUserIdsByStudentId.set(normalizedStudentId, doc._id);
    }
  }

  return { user: doc, storageMode: mode };
}

export function deriveNameFromEmail(email: string): string {
  const localPart = email.split('@')[0] || '';
  const parts = localPart
    .replace(/[0-9]+/g, ' ')
    .split(/[\._\-\+]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (parts.length === 0) {
    return 'Demo Student';
  }

  const capitalized = parts
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

  return capitalized.length >= 2 ? capitalized : 'Demo Student';
}

export function deriveCourseAndSemester(email: string): {
  course: StudentCourse;
  semester: StudentSemester;
} {
  const lower = email.toLowerCase();
  let course: StudentCourse = 'BCA';
  if (lower.includes('mca')) {
    course = 'MCA';
  } else if (lower.includes('bba')) {
    course = 'BBA';
  }

  let semester: StudentSemester = 1;
  const semMatch =
    lower.match(/sem(?:ester)?[\-_]?([1-6])/i) ||
    lower.match(/s([1-6])/i) ||
    lower.match(/([1-6])/);
  if (semMatch) {
    const parsed = parseInt(semMatch[1], 10);
    if (parsed >= 1 && parsed <= 6) {
      semester = parsed as StudentSemester;
    }
  }

  return { course, semester };
}

export async function findOrCreateDemoStudentUser(
  email: string,
  rawPassword?: string,
): Promise<{ user: UserDocument; created: boolean; storageMode: AuthStorageMode }> {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    const { mode } = await getDbIfAvailable();
    return { user: existing, created: false, storageMode: mode };
  }

  const fullName = deriveNameFromEmail(normalizedEmail);
  const { course, semester } = deriveCourseAndSemester(normalizedEmail);
  const password = rawPassword && rawPassword.trim().length > 0 ? rawPassword : 'demoPassword123';
  const studentId = `1CG26-${course}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  try {
    const result = await createStudentUser({
      fullName,
      email: normalizedEmail,
      studentId,
      password,
      course,
      semester,
      isDemoAccount: true,
    });
    return { user: result.user, created: true, storageMode: result.storageMode };
  } catch {
    // If concurrent creation or index conflict occurred, fetch existing user
    const rechecked = await findUserByEmail(normalizedEmail);
    if (rechecked) {
      const { mode } = await getDbIfAvailable();
      return { user: rechecked, created: false, storageMode: mode };
    }
    // Retry once with a new student ID in case of an unlikely USN collision
    const fallbackStudentId = `1CG26-${course}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const retryResult = await createStudentUser({
      fullName,
      email: normalizedEmail,
      studentId: fallbackStudentId,
      password,
      course,
      semester,
      isDemoAccount: true,
    });
    return { user: retryResult.user, created: true, storageMode: retryResult.storageMode };
  }
}

export async function recordUserLogin(userId: string): Promise<void> {
  const { db } = await getDbIfAvailable();
  const now = new Date();
  if (db) {
    await db
      .collection<UserDocument>(COLLECTIONS.users)
      .updateOne({ _id: userId }, { $set: { lastLoginAt: now, updatedAt: now } });
    return;
  }
  const existing = memoryUsersById.get(userId);
  if (existing) {
    existing.lastLoginAt = now;
    existing.updatedAt = now;
  }
}

export async function issuePasswordResetToken(email: string): Promise<{
  issued: boolean;
  rawToken?: string;
  expiresAt?: Date;
}> {
  const normalized = email.trim().toLowerCase();
  const user = await findUserByEmail(normalized);
  if (!user || user.isDemoAccount) {
    return { issued: false };
  }

  const rawToken = crypto.randomBytes(6).toString('hex').toUpperCase(); // 12-char single-use code
  const tokenHash = hashResetToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

  const tokenDoc: PasswordResetTokenDocument = {
    _id: `rst_${crypto.randomBytes(8).toString('hex')}`,
    userId: user._id,
    email: normalized,
    tokenHash,
    expiresAt,
    used: false,
    createdAt: now,
  };

  const { db } = await getDbIfAvailable();
  if (db) {
    // Invalidate any previous unused reset tokens for this user
    await db
      .collection<PasswordResetTokenDocument>(COLLECTIONS.passwordResetTokens)
      .updateMany({ userId: user._id, used: false }, { $set: { used: true } });
    await db.collection<PasswordResetTokenDocument>(COLLECTIONS.passwordResetTokens).insertOne(tokenDoc);
  } else {
    for (const existing of memoryResetTokens) {
      if (existing.userId === user._id && !existing.used) {
        existing.used = true;
      }
    }
    memoryResetTokens.push(tokenDoc);
    // Bound in-memory token growth
    if (memoryResetTokens.length > 200) {
      const cutoff = Date.now() - RESET_TOKEN_TTL_MS;
      for (let i = memoryResetTokens.length - 1; i >= 0; i -= 1) {
        if (memoryResetTokens[i].used || memoryResetTokens[i].expiresAt.getTime() < cutoff) {
          memoryResetTokens.splice(i, 1);
        }
      }
    }
  }

  return { issued: true, rawToken, expiresAt };
}

export async function consumeResetTokenAndUpdatePassword(params: {
  email: string;
  token: string;
  newPassword: string;
}): Promise<void> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const tokenHash = hashResetToken(params.token);
  const now = new Date();
  const { db } = await getDbIfAvailable();

  let matchedUserId: string | null = null;

  if (db) {
    const tokenDoc = await db
      .collection<PasswordResetTokenDocument>(COLLECTIONS.passwordResetTokens)
      .findOne({
        email: normalizedEmail,
        tokenHash,
        used: false,
        expiresAt: { $gt: now },
      });

    if (!tokenDoc) {
      throw new AppError(
        'Invalid or expired verification code. Please request a new password reset.',
        400,
        'INVALID_RESET_TOKEN',
      );
    }

    const markResult = await db
      .collection<PasswordResetTokenDocument>(COLLECTIONS.passwordResetTokens)
      .updateOne({ _id: tokenDoc._id, used: false }, { $set: { used: true } });

    if (markResult.modifiedCount !== 1) {
      throw new AppError(
        'This verification code has already been used. Please request a new one.',
        400,
        'INVALID_RESET_TOKEN',
      );
    }

    matchedUserId = tokenDoc.userId;

    const targetUser = await db
      .collection<UserDocument>(COLLECTIONS.users)
      .findOne({ _id: matchedUserId });
    if (!targetUser || targetUser.isDemoAccount) {
      throw new AppError(
        'Invalid or expired verification code. Please request a new password reset.',
        400,
        'INVALID_RESET_TOKEN',
      );
    }

    const { salt, hash } = hashPassword(params.newPassword);
    await db.collection<UserDocument>(COLLECTIONS.users).updateOne(
      { _id: matchedUserId, isDemoAccount: { $ne: true } },
      {
        $set: { passwordHash: hash, passwordSalt: salt, updatedAt: now },
        $inc: { tokenVersion: 1 }, // Revoke all previously issued session cookies
      },
    );
    return;
  }

  const found = memoryResetTokens.find(
    (entry) =>
      entry.email === normalizedEmail &&
      entry.tokenHash === tokenHash &&
      !entry.used &&
      entry.expiresAt.getTime() > now.getTime(),
  );

  if (!found) {
    throw new AppError(
      'Invalid or expired verification code. Please request a new password reset.',
      400,
      'INVALID_RESET_TOKEN',
    );
  }

  found.used = true;
  matchedUserId = found.userId;

  const user = memoryUsersById.get(matchedUserId);
  if (!user || user.isDemoAccount) {
    throw new AppError(
      'Invalid or expired verification code. Please request a new password reset.',
      400,
      'INVALID_RESET_TOKEN',
    );
  }
  const { salt, hash } = hashPassword(params.newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.tokenVersion += 1;
  user.updatedAt = now;
}
