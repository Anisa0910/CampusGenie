import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type AdminAccountDocument,
  type AdminRequestDocument,
  type AdminRequestStatus,
} from '../../models/types.ts';
import { hashPassword, verifyPassword, type AuthStorageMode } from './userStore.ts';

export interface PublicAdminRequest {
  id: string;
  fullName: string;
  email: string;
  department: string;
  reason: string;
  status: AdminRequestStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAdminAccount {
  id: string;
  fullName: string;
  email: string;
  department: string;
  role: 'admin';
  isSuperAdmin: boolean;
  status: 'active' | 'disabled';
  approvedBy: string;
  createdAt: string;
  lastLoginAt?: string;
}

const memoryRequestsById = new Map<string, AdminRequestDocument>();
const memoryAccountsById = new Map<string, AdminAccountDocument>();
const memoryAccountIdsByEmail = new Map<string, string>();
let adminIndexesEnsured = false;

async function getDbIfAvailable(): Promise<{ db: Db | null; mode: AuthStorageMode }> {
  const db = await tryConnectToDatabase();
  if (!db) {
    return { db: null, mode: 'server_memory' };
  }
  if (!adminIndexesEnsured) {
    try {
      await Promise.all([
        db
          .collection<AdminAccountDocument>(COLLECTIONS.adminAccounts)
          .createIndex({ email: 1 }, { unique: true }),
        db
          .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
          .createIndex({ email: 1, status: 1 }),
        db
          .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
          .createIndex({ createdAt: -1 }),
      ]);
      adminIndexesEnsured = true;
    } catch {
      return { db: null, mode: 'server_memory' };
    }
  }
  return { db, mode: 'mongodb' };
}

function toPublicRequest(doc: AdminRequestDocument): PublicAdminRequest {
  return {
    id: doc._id,
    fullName: doc.fullName,
    email: doc.email,
    department: doc.department,
    reason: doc.reason,
    status: doc.status,
    reviewedBy: doc.reviewedBy,
    reviewedAt: doc.reviewedAt?.toISOString(),
    rejectionReason: doc.rejectionReason,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toPublicAccount(doc: AdminAccountDocument): PublicAdminAccount {
  return {
    id: doc._id,
    fullName: doc.fullName,
    email: doc.email,
    department: doc.department,
    role: 'admin',
    isSuperAdmin: Boolean(doc.isSuperAdmin),
    status: doc.status,
    approvedBy: doc.approvedBy,
    createdAt: doc.createdAt.toISOString(),
    lastLoginAt: doc.lastLoginAt?.toISOString(),
  };
}

export async function createAdminRequest(params: {
  fullName: string;
  email: string;
  department: string;
  reason: string;
  password: string;
}): Promise<{ request: PublicAdminRequest; storageMode: AuthStorageMode }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const { db, mode } = await getDbIfAvailable();

  const existingAccount = db
    ? await db
        .collection<AdminAccountDocument>(COLLECTIONS.adminAccounts)
        .findOne({ email: normalizedEmail })
    : memoryAccountIdsByEmail.has(normalizedEmail)
      ? memoryAccountsById.get(memoryAccountIdsByEmail.get(normalizedEmail)!)
      : null;

  if (existingAccount) {
    throw new AppError(
      'An administrator account with this email already exists. Please sign in instead.',
      409,
      'ADMIN_EMAIL_EXISTS',
    );
  }

  const existingPending = db
    ? await db
        .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
        .findOne({ email: normalizedEmail, status: 'pending' })
    : Array.from(memoryRequestsById.values()).find(
        (r) => r.email === normalizedEmail && r.status === 'pending',
      ) ?? null;

  if (existingPending) {
    throw new AppError(
      'A pending administrator request already exists for this email address.',
      409,
      'ADMIN_REQUEST_PENDING',
    );
  }

  const now = new Date();
  const { salt, hash } = hashPassword(params.password);
  const doc: AdminRequestDocument = {
    _id: `admreq_${crypto.randomBytes(8).toString('hex')}`,
    fullName: params.fullName,
    email: normalizedEmail,
    department: params.department,
    reason: params.reason,
    passwordHash: hash,
    passwordSalt: salt,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    await db.collection<AdminRequestDocument>(COLLECTIONS.adminRequests).insertOne(doc);
  } else {
    memoryRequestsById.set(doc._id, doc);
  }

  return { request: toPublicRequest(doc), storageMode: mode };
}

export async function listAdminRequests(
  status?: AdminRequestStatus,
): Promise<{ requests: PublicAdminRequest[]; storageMode: AuthStorageMode }> {
  const { db, mode } = await getDbIfAvailable();
  if (db) {
    const query = status ? { status } : {};
    const docs = await db
      .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
      .find(query)
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();
    return { requests: docs.map(toPublicRequest), storageMode: mode };
  }

  const all = Array.from(memoryRequestsById.values())
    .filter((r) => (!status ? true : r.status === status))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return { requests: all.map(toPublicRequest), storageMode: mode };
}

export async function listAdminAccounts(): Promise<{
  accounts: PublicAdminAccount[];
  storageMode: AuthStorageMode;
}> {
  const { db, mode } = await getDbIfAvailable();
  if (db) {
    const docs = await db
      .collection<AdminAccountDocument>(COLLECTIONS.adminAccounts)
      .find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();
    return { accounts: docs.map(toPublicAccount), storageMode: mode };
  }

  const all = Array.from(memoryAccountsById.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  return { accounts: all.map(toPublicAccount), storageMode: mode };
}

export async function approveAdminRequest(
  requestId: string,
  reviewedBy: string,
): Promise<{ request: PublicAdminRequest; account: PublicAdminAccount }> {
  const { db } = await getDbIfAvailable();
  const now = new Date();

  const requestDoc = db
    ? await db
        .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
        .findOne({ _id: requestId })
    : memoryRequestsById.get(requestId) ?? null;

  if (!requestDoc) {
    throw new AppError('Administrator request not found.', 404, 'REQUEST_NOT_FOUND');
  }
  if (requestDoc.status !== 'pending') {
    throw new AppError(
      `This request has already been ${requestDoc.status}.`,
      409,
      'REQUEST_ALREADY_REVIEWED',
    );
  }

  const existingAccount = db
    ? await db
        .collection<AdminAccountDocument>(COLLECTIONS.adminAccounts)
        .findOne({ email: requestDoc.email })
    : memoryAccountIdsByEmail.has(requestDoc.email)
      ? memoryAccountsById.get(memoryAccountIdsByEmail.get(requestDoc.email)!)
      : null;

  if (existingAccount) {
    throw new AppError(
      'An administrator account with this email already exists.',
      409,
      'ADMIN_EMAIL_EXISTS',
    );
  }

  const accountDoc: AdminAccountDocument = {
    _id: `adm_${crypto.randomBytes(8).toString('hex')}`,
    fullName: requestDoc.fullName,
    email: requestDoc.email,
    department: requestDoc.department,
    passwordHash: requestDoc.passwordHash,
    passwordSalt: requestDoc.passwordSalt,
    role: 'admin',
    isSuperAdmin: false,
    status: 'active',
    approvedBy: reviewedBy,
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    const updateRes = await db
      .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
      .updateOne(
        { _id: requestId, status: 'pending' },
        {
          $set: {
            status: 'approved',
            reviewedBy,
            reviewedAt: now,
            updatedAt: now,
          },
        },
      );
    if (updateRes.modifiedCount !== 1) {
      throw new AppError('This request has already been reviewed.', 409, 'REQUEST_ALREADY_REVIEWED');
    }
    try {
      await db.collection<AdminAccountDocument>(COLLECTIONS.adminAccounts).insertOne(accountDoc);
    } catch (err) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        throw new AppError(
          'An administrator account with this email already exists.',
          409,
          'ADMIN_EMAIL_EXISTS',
        );
      }
      throw err;
    }
    requestDoc.status = 'approved';
    requestDoc.reviewedBy = reviewedBy;
    requestDoc.reviewedAt = now;
    requestDoc.updatedAt = now;
  } else {
    requestDoc.status = 'approved';
    requestDoc.reviewedBy = reviewedBy;
    requestDoc.reviewedAt = now;
    requestDoc.updatedAt = now;
    memoryAccountsById.set(accountDoc._id, accountDoc);
    memoryAccountIdsByEmail.set(accountDoc.email, accountDoc._id);
  }

  return {
    request: toPublicRequest(requestDoc),
    account: toPublicAccount(accountDoc),
  };
}

export async function rejectAdminRequest(
  requestId: string,
  reviewedBy: string,
  rejectionReason?: string,
): Promise<{ request: PublicAdminRequest }> {
  const { db } = await getDbIfAvailable();
  const now = new Date();

  const requestDoc = db
    ? await db
        .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
        .findOne({ _id: requestId })
    : memoryRequestsById.get(requestId) ?? null;

  if (!requestDoc) {
    throw new AppError('Administrator request not found.', 404, 'REQUEST_NOT_FOUND');
  }
  if (requestDoc.status !== 'pending') {
    throw new AppError(
      `This request has already been ${requestDoc.status}.`,
      409,
      'REQUEST_ALREADY_REVIEWED',
    );
  }

  if (db) {
    const updateRes = await db
      .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
      .updateOne(
        { _id: requestId, status: 'pending' },
        {
          $set: {
            status: 'rejected',
            reviewedBy,
            reviewedAt: now,
            ...(rejectionReason ? { rejectionReason } : {}),
            updatedAt: now,
          },
        },
      );
    if (updateRes.modifiedCount !== 1) {
      throw new AppError('This request has already been reviewed.', 409, 'REQUEST_ALREADY_REVIEWED');
    }
  }

  requestDoc.status = 'rejected';
  requestDoc.reviewedBy = reviewedBy;
  requestDoc.reviewedAt = now;
  requestDoc.rejectionReason = rejectionReason;
  requestDoc.updatedAt = now;

  return { request: toPublicRequest(requestDoc) };
}

export type AdminLoginCheckResult =
  | { status: 'ok'; account: PublicAdminAccount }
  | { status: 'pending' }
  | { status: 'rejected' }
  | { status: 'disabled' }
  | { status: 'invalid' };

export async function verifyApprovedAdminCredentials(
  email: string,
  password: string,
): Promise<AdminLoginCheckResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const { db } = await getDbIfAvailable();

  const account = db
    ? await db
        .collection<AdminAccountDocument>(COLLECTIONS.adminAccounts)
        .findOne({ email: normalizedEmail })
    : memoryAccountIdsByEmail.has(normalizedEmail)
      ? memoryAccountsById.get(memoryAccountIdsByEmail.get(normalizedEmail)!)
      : null;

  if (account) {
    if (!verifyPassword(password, account.passwordSalt, account.passwordHash)) {
      return { status: 'invalid' };
    }
    if (account.status !== 'active') {
      return { status: 'disabled' };
    }
    const now = new Date();
    if (db) {
      await db
        .collection<AdminAccountDocument>(COLLECTIONS.adminAccounts)
        .updateOne({ _id: account._id }, { $set: { lastLoginAt: now, updatedAt: now } });
    } else {
      account.lastLoginAt = now;
      account.updatedAt = now;
    }
    return { status: 'ok', account: toPublicAccount(account) };
  }

  // Only reveal pending/rejected state if the caller actually knows the request password
  const latestRequest = db
    ? await db
        .collection<AdminRequestDocument>(COLLECTIONS.adminRequests)
        .findOne({ email: normalizedEmail }, { sort: { createdAt: -1 } })
    : Array.from(memoryRequestsById.values())
        .filter((r) => r.email === normalizedEmail)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;

  if (
    latestRequest &&
    verifyPassword(password, latestRequest.passwordSalt, latestRequest.passwordHash)
  ) {
    if (latestRequest.status === 'pending') {
      return { status: 'pending' };
    }
    if (latestRequest.status === 'rejected') {
      return { status: 'rejected' };
    }
  }

  return { status: 'invalid' };
}
