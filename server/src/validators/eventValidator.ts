import { AppError } from '../middleware/errorHandler.ts';
import type { EventCategory, EventStatus } from '../models/types.ts';
import { isValidTimeZone, sanitizePlainText } from './plannerValidator.ts';

export const VALID_EVENT_CATEGORIES: readonly EventCategory[] = [
  'Academic',
  'Technical',
  'Cultural',
  'Sports',
];

export const VALID_EVENT_STATUSES: readonly EventStatus[] = [
  'active',
  'cancelled',
  'archived',
];

const CATEGORY_MAP = new Map<string, EventCategory>(
  VALID_EVENT_CATEGORIES.map((c) => [c.toLowerCase(), c]),
);

const STATUS_MAP = new Map<string, EventStatus>(
  VALID_EVENT_STATUSES.map((s) => [s.toLowerCase(), s]),
);

export interface ValidatedEventCreateInput {
  title: string;
  description: string;
  category: EventCategory;
  startAt: Date;
  endAt?: Date;
  venue: string;
  status: EventStatus;
  isPublic: boolean;
}

export interface ValidatedEventUpdateInput {
  title?: string;
  description?: string;
  category?: EventCategory;
  startAt?: Date;
  endAt?: Date | null;
  venue?: string;
  status?: EventStatus;
  isPublic?: boolean;
}

export interface ValidatedEventLookupArgs {
  fromDate?: Date;
  toDate?: Date;
  category?: EventCategory;
  searchText?: string;
  limit: number;
  timeline: 'upcoming' | 'past' | 'all';
  timezone: string;
}

export function validateEventId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !/^evt_[a-f0-9]{16}$/.test(rawId.trim())) {
    throw new AppError('Invalid event identifier.', 400, 'INVALID_EVENT_ID');
  }
  return rawId.trim();
}

export function parseUtcDateInput(
  raw: unknown,
  boundary: 'start' | 'end' = 'start',
): Date | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Handle pure YYYY-MM-DD using Asia/Kolkata (UTC+05:30) day boundaries
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [yStr, mStr, dStr] = trimmed.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (
      probe.getUTCFullYear() !== y ||
      probe.getUTCMonth() !== m - 1 ||
      probe.getUTCDate() !== d
    ) {
      return null;
    }
    const isoWithOffset =
      boundary === 'end'
        ? `${trimmed}T23:59:59.999+05:30`
        : `${trimmed}T00:00:00.000+05:30`;
    const parsed = new Date(isoWithOffset);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Require explicit ISO timestamp (with Z or +-HH:MM offset, or full datetime)
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.test(trimmed)) {
    return null;
  }

  // If no offset specified, treat as Asia/Kolkata (+05:30)
  const normalized = /(Z|[+-]\d{2}:\d{2})$/.test(trimmed) ? trimmed : `${trimmed}+05:30`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function validateCreateEventInput(body: unknown): ValidatedEventCreateInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Event payload must be a JSON object.', 400, 'INVALID_BODY');
  }
  const obj = body as Record<string, unknown>;

  const title = sanitizePlainText(obj.title, 120);
  if (title.length < 3) {
    throw new AppError('Event title must be at least 3 characters.', 400, 'INVALID_EVENT_TITLE');
  }

  const description = sanitizePlainText(obj.description, 1500);
  if (description.length < 5) {
    throw new AppError(
      'Event description must be at least 5 characters.',
      400,
      'INVALID_EVENT_DESCRIPTION',
    );
  }

  const rawCategory = typeof obj.category === 'string' ? obj.category.trim().toLowerCase() : '';
  const category = CATEGORY_MAP.get(rawCategory);
  if (!category) {
    throw new AppError(
      'Event category must be Academic, Technical, Cultural, or Sports.',
      400,
      'INVALID_EVENT_CATEGORY',
    );
  }

  const startAt = parseUtcDateInput(obj.startAt, 'start');
  if (!startAt) {
    throw new AppError(
      'Start date/time must be a valid ISO-8601 date or timestamp.',
      400,
      'INVALID_START_DATE',
    );
  }

  let endAt: Date | undefined;
  if (obj.endAt !== undefined && obj.endAt !== null && obj.endAt !== '') {
    const parsedEnd = parseUtcDateInput(obj.endAt, 'end');
    if (!parsedEnd) {
      throw new AppError(
        'End date/time must be a valid ISO-8601 date or timestamp.',
        400,
        'INVALID_END_DATE',
      );
    }
    if (parsedEnd.getTime() <= startAt.getTime()) {
      throw new AppError(
        'Event end date/time must be strictly after start date/time.',
        400,
        'INVALID_EVENT_RANGE',
      );
    }
    endAt = parsedEnd;
  }

  const venue = sanitizePlainText(obj.venue, 140);
  if (venue.length < 2) {
    throw new AppError('Event venue must be at least 2 characters.', 400, 'INVALID_EVENT_VENUE');
  }

  let status: EventStatus = 'active';
  if (obj.status !== undefined) {
    const mapped =
      typeof obj.status === 'string' ? STATUS_MAP.get(obj.status.trim().toLowerCase()) : undefined;
    if (!mapped) {
      throw new AppError('Event status must be active, cancelled, or archived.', 400, 'INVALID_STATUS');
    }
    status = mapped;
  }

  const isPublic = obj.isPublic === undefined ? true : Boolean(obj.isPublic);

  return {
    title,
    description,
    category,
    startAt,
    endAt,
    venue,
    status,
    isPublic,
  };
}

export function validateUpdateEventInput(body: unknown): ValidatedEventUpdateInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Event update payload must be a JSON object.', 400, 'INVALID_BODY');
  }
  const obj = body as Record<string, unknown>;
  const updates: ValidatedEventUpdateInput = {};

  if (obj.title !== undefined) {
    const title = sanitizePlainText(obj.title, 120);
    if (title.length < 3) {
      throw new AppError('Event title must be at least 3 characters.', 400, 'INVALID_EVENT_TITLE');
    }
    updates.title = title;
  }

  if (obj.description !== undefined) {
    const description = sanitizePlainText(obj.description, 1500);
    if (description.length < 5) {
      throw new AppError(
        'Event description must be at least 5 characters.',
        400,
        'INVALID_EVENT_DESCRIPTION',
      );
    }
    updates.description = description;
  }

  if (obj.category !== undefined) {
    const cat =
      typeof obj.category === 'string' ? CATEGORY_MAP.get(obj.category.trim().toLowerCase()) : undefined;
    if (!cat) {
      throw new AppError(
        'Event category must be Academic, Technical, Cultural, or Sports.',
        400,
        'INVALID_EVENT_CATEGORY',
      );
    }
    updates.category = cat;
  }

  if (obj.startAt !== undefined) {
    const startAt = parseUtcDateInput(obj.startAt, 'start');
    if (!startAt) {
      throw new AppError('Invalid start date/time.', 400, 'INVALID_START_DATE');
    }
    updates.startAt = startAt;
  }

  if (obj.endAt !== undefined) {
    if (obj.endAt === null || obj.endAt === '') {
      updates.endAt = null;
    } else {
      const endAt = parseUtcDateInput(obj.endAt, 'end');
      if (!endAt) {
        throw new AppError('Invalid end date/time.', 400, 'INVALID_END_DATE');
      }
      updates.endAt = endAt;
    }
  }

  if (obj.venue !== undefined) {
    const venue = sanitizePlainText(obj.venue, 140);
    if (venue.length < 2) {
      throw new AppError('Event venue must be at least 2 characters.', 400, 'INVALID_EVENT_VENUE');
    }
    updates.venue = venue;
  }

  if (obj.status !== undefined) {
    const st =
      typeof obj.status === 'string' ? STATUS_MAP.get(obj.status.trim().toLowerCase()) : undefined;
    if (!st) {
      throw new AppError('Event status must be active, cancelled, or archived.', 400, 'INVALID_STATUS');
    }
    updates.status = st;
  }

  if (obj.isPublic !== undefined) {
    if (typeof obj.isPublic !== 'boolean') {
      throw new AppError('isPublic must be a boolean.', 400, 'INVALID_VISIBILITY');
    }
    updates.isPublic = obj.isPublic;
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid event fields supplied to update.', 400, 'EMPTY_UPDATE');
  }

  return updates;
}

const ALLOWED_LOOKUP_KEYS = new Set([
  'fromDate',
  'toDate',
  'category',
  'searchText',
  'limit',
  'timeline',
  'tz',
  'q',
]);

export function validateEventLookupArgs(
  rawArgs: unknown,
  options?: { allowArbitraryFromModel?: boolean },
): ValidatedEventLookupArgs {
  if (rawArgs === undefined || rawArgs === null) {
    return {
      limit: 10,
      timeline: 'upcoming',
      timezone: 'Asia/Kolkata',
    };
  }
  if (typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
    throw new AppError('Event lookup arguments must be an object.', 400, 'INVALID_TOOL_ARGS');
  }

  const obj = rawArgs as Record<string, unknown>;
  if (!options?.allowArbitraryFromModel) {
    for (const key of Object.keys(obj)) {
      if (!ALLOWED_LOOKUP_KEYS.has(key)) {
        throw new AppError(`Unsupported lookup parameter "${key}".`, 400, 'UNSUPPORTED_TOOL_ARG');
      }
    }
  }

  let fromDate: Date | undefined;
  if (obj.fromDate !== undefined && obj.fromDate !== null && obj.fromDate !== '') {
    const parsed = parseUtcDateInput(obj.fromDate, 'start');
    if (!parsed) {
      throw new AppError('Invalid fromDate format.', 400, 'INVALID_FROM_DATE');
    }
    fromDate = parsed;
  }

  let toDate: Date | undefined;
  if (obj.toDate !== undefined && obj.toDate !== null && obj.toDate !== '') {
    const parsed = parseUtcDateInput(obj.toDate, 'end');
    if (!parsed) {
      throw new AppError('Invalid toDate format.', 400, 'INVALID_TO_DATE');
    }
    toDate = parsed;
  }

  if (fromDate && toDate && toDate.getTime() < fromDate.getTime()) {
    throw new AppError('toDate must not be earlier than fromDate.', 400, 'INVALID_DATE_RANGE');
  }

  let category: EventCategory | undefined;
  if (obj.category !== undefined && obj.category !== null && obj.category !== '' && obj.category !== 'All') {
    if (typeof obj.category !== 'string') {
      throw new AppError('category must be a string.', 400, 'INVALID_CATEGORY');
    }
    const mapped = CATEGORY_MAP.get(obj.category.trim().toLowerCase());
    if (!mapped) {
      throw new AppError(
        'category must be Academic, Technical, Cultural, or Sports.',
        400,
        'INVALID_CATEGORY',
      );
    }
    category = mapped;
  }

  const rawSearch = obj.searchText ?? obj.q;
  let searchText: string | undefined;
  if (rawSearch !== undefined && rawSearch !== null && rawSearch !== '') {
    if (typeof rawSearch !== 'string') {
      throw new AppError('searchText must be a plain string.', 400, 'INVALID_SEARCH_TEXT');
    }
    const clean = sanitizePlainText(rawSearch, 80);
    if (clean) {
      searchText = clean;
    }
  }

  let limit = 10;
  if (obj.limit !== undefined && obj.limit !== null && obj.limit !== '') {
    const num = Number(obj.limit);
    if (!Number.isFinite(num) || num < 1) {
      throw new AppError('limit must be a positive number.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Math.floor(num), 20);
  }

  let timeline: 'upcoming' | 'past' | 'all' = 'upcoming';
  if (obj.timeline !== undefined && obj.timeline !== null && obj.timeline !== '') {
    if (obj.timeline === 'upcoming' || obj.timeline === 'past' || obj.timeline === 'all') {
      timeline = obj.timeline;
    } else {
      throw new AppError('timeline must be upcoming, past, or all.', 400, 'INVALID_TIMELINE');
    }
  }

  let timezone = 'Asia/Kolkata';
  if (obj.tz !== undefined && obj.tz !== null && obj.tz !== '') {
    if (typeof obj.tz !== 'string' || !isValidTimeZone(obj.tz.trim())) {
      throw new AppError('Invalid timezone parameter.', 400, 'INVALID_TIMEZONE');
    }
    timezone = obj.tz.trim();
  }

  return {
    fromDate,
    toDate,
    category,
    searchText,
    limit,
    timeline,
    timezone,
  };
}
