import type { NextFunction, Response } from 'express';
import type { AdminAuthenticatedRequest } from '../middleware/adminAuth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { AuthenticatedRequest } from '../middleware/session.ts';
import {
  createAdminEvent,
  deleteAdminEvent,
  getPublicEventById,
  listAdminEvents,
  queryPublicEvents,
  updateAdminEvent,
} from '../services/events/eventStore.ts';
import {
  validateCreateEventInput,
  validateEventId,
  validateEventLookupArgs,
  validateUpdateEventInput,
} from '../validators/eventValidator.ts';
import { isValidTimeZone } from '../validators/plannerValidator.ts';

export async function getPublicEvents(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.sessionUser?.id) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const args = validateEventLookupArgs({
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
      category: req.query.category,
      searchText: req.query.q,
      limit: req.query.limit,
      timeline: req.query.timeline,
      tz: req.query.tz,
    });

    const result = await queryPublicEvents(args);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getPublicEventDetail(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.sessionUser?.id) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const eventId = validateEventId(req.params.id);
    const rawTz = typeof req.query.tz === 'string' ? req.query.tz.trim() : '';
    const timezone = rawTz || 'Asia/Kolkata';
    if (!isValidTimeZone(timezone)) {
      throw new AppError('Invalid timezone parameter.', 400, 'INVALID_TIMEZONE');
    }

    const event = await getPublicEventById(eventId, timezone);
    res.status(200).json({ event, timezone });
  } catch (error) {
    next(error);
  }
}

export async function getAdminEvents(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.adminUser) {
      throw new AppError('Administrator authorization required.', 401, 'ADMIN_UNAUTHORIZED');
    }
    const rawTz = typeof req.query.tz === 'string' ? req.query.tz.trim() : '';
    const timezone = rawTz && isValidTimeZone(rawTz) ? rawTz : 'Asia/Kolkata';
    const result = await listAdminEvents(timezone);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function postAdminEvent(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const adminId = req.adminUser?.id;
    if (!adminId) {
      throw new AppError('Administrator authorization required.', 401, 'ADMIN_UNAUTHORIZED');
    }

    const validated = validateCreateEventInput(req.body);
    const result = await createAdminEvent(validated, adminId);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function patchAdminEvent(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.adminUser) {
      throw new AppError('Administrator authorization required.', 401, 'ADMIN_UNAUTHORIZED');
    }

    const eventId = validateEventId(req.params.id);
    const updates = validateUpdateEventInput(req.body);
    const result = await updateAdminEvent(eventId, updates);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function removeAdminEvent(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.adminUser) {
      throw new AppError('Administrator authorization required.', 401, 'ADMIN_UNAUTHORIZED');
    }

    const eventId = validateEventId(req.params.id);
    await deleteAdminEvent(eventId);
    res.status(200).json({ deleted: true, eventId });
  } catch (error) {
    next(error);
  }
}
