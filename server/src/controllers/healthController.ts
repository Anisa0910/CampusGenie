import type { NextFunction, Request, Response } from 'express';
import { checkSystemHealth } from '../services/healthService.ts';

export async function getHealth(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const health = await checkSystemHealth();
    res.status(200).json(health);
  } catch (error) {
    next(error);
  }
}
