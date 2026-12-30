import type { NextFunction, Response } from 'express';
import { AppError } from './errorHandler.ts';
import type { AuthenticatedRequest } from './session.ts';

interface RateBucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const key = req.sessionUser?.id
      ? `${req.sessionUser.id}:${req.ip || 'unknown'}`
      : req.ip || 'anonymous';
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(new AppError(options.message, 429, 'RATE_LIMITED'));
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);

    // Opportunistic cleanup so memory stays bounded
    if (buckets.size > 500) {
      for (const [entryKey, entryBucket] of buckets.entries()) {
        if (entryBucket.timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(entryKey);
        }
      }
    }

    next();
  };
}

export const chatRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  message: 'Too many chat requests in a short window. Please wait a moment and try again.',
});
