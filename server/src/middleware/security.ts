import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9_-]{8,64}$/;

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id')?.trim() ?? '';
  const requestId = SAFE_REQUEST_ID.test(incomingId) ? incomingId : crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), usb=()');
  next();
}
