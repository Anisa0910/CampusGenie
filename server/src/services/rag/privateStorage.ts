import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../middleware/errorHandler.ts';

const PRIVATE_UPLOAD_ROOT = path.resolve(process.cwd(), 'private_uploads');

function resolveSafePath(storageKey: string): string {
  const safeName = path.basename(storageKey);
  if (!safeName || safeName !== storageKey || safeName.includes('..')) {
    throw new AppError('Invalid storage key.', 400, 'INVALID_STORAGE_KEY');
  }
  const resolved = path.resolve(PRIVATE_UPLOAD_ROOT, safeName);
  if (!resolved.startsWith(PRIVATE_UPLOAD_ROOT + path.sep)) {
    throw new AppError('Invalid storage path.', 400, 'INVALID_STORAGE_PATH');
  }
  return resolved;
}

export function createPrivateStorageKey(extension: string): string {
  return `${crypto.randomUUID()}${extension}`;
}

export async function savePrivateFile(storageKey: string, buffer: Buffer): Promise<void> {
  await fs.mkdir(PRIVATE_UPLOAD_ROOT, { recursive: true });
  const target = resolveSafePath(storageKey);
  await fs.writeFile(target, buffer);
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  const target = resolveSafePath(storageKey);
  try {
    return await fs.readFile(target);
  } catch {
    throw new AppError('Original uploaded file is no longer available in private storage.', 404, 'FILE_NOT_FOUND');
  }
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  const target = resolveSafePath(storageKey);
  try {
    await fs.unlink(target);
  } catch {
    // Ignore if already removed
  }
}
