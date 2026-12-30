import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { getServerConfig } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type EventCategory,
  type EventStatus,
} from '../../models/types.ts';
import type {
  ValidatedEventCreateInput,
  ValidatedEventLookupArgs,
  ValidatedEventUpdateInput,
} from '../../validators/eventValidator.ts';
import type { StorageMode } from '../chat/conversationStore.ts';

export interface PublicCampusEvent {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  startAtUtc: string;
  endAtUtc?: string;
  startAtFormatted: string;
  endAtFormatted?: string;
  timezone: string;
  venue: string;
  status: 'active';
}

export interface AdminCampusEvent {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  startAtUtc: string;
  endAtUtc?: string;
  startAtFormatted: string;
  endAtFormatted?: string;
  timezone: string;
  venue: string;
  status: EventStatus;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface MongoEventDoc {
  _id: string;
  title: string;
  description: string;
  category: EventCategory;
  startAt: Date;
  endAt?: Date;
  venue: string;
  status: EventStatus;
  isPublic: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const memoryEvents = new Map<string, MongoEventDoc>();
let eventIndexesEnsured = false;

function formatDateInTimezone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getDbIfAvailable(): Promise<{ db: Db | null; mode: StorageMode }> {
  const db = await tryConnectToDatabase();
  if (!db) {
    return { db: null, mode: 'server_memory' };
  }

  if (!eventIndexesEnsured) {
    try {
      await Promise.all([
        db
          .collection<MongoEventDoc>(COLLECTIONS.events)
          .createIndex({ status: 1, isPublic: 1, startAt: 1 }),
        db
          .collection<MongoEventDoc>(COLLECTIONS.events)
          .createIndex({ category: 1, status: 1, startAt: 1 }),
      ]);
      eventIndexesEnsured = true;
    } catch {
      return { db: null, mode: 'server_memory' };
    }
  }

  return { db, mode: 'mongodb' };
}

function toPublicEvent(doc: MongoEventDoc, timezone: string): PublicCampusEvent {
  return {
    id: doc._id,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    startAtUtc: doc.startAt.toISOString(),
    endAtUtc: doc.endAt ? doc.endAt.toISOString() : undefined,
    startAtFormatted: formatDateInTimezone(doc.startAt, timezone),
    endAtFormatted: doc.endAt ? formatDateInTimezone(doc.endAt, timezone) : undefined,
    timezone,
    venue: doc.venue,
    status: 'active',
  };
}

function toAdminEvent(doc: MongoEventDoc, timezone = 'Asia/Kolkata'): AdminCampusEvent {
  return {
    id: doc._id,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    startAtUtc: doc.startAt.toISOString(),
    endAtUtc: doc.endAt ? doc.endAt.toISOString() : undefined,
    startAtFormatted: formatDateInTimezone(doc.startAt, timezone),
    endAtFormatted: doc.endAt ? formatDateInTimezone(doc.endAt, timezone) : undefined,
    timezone,
    venue: doc.venue,
    status: doc.status,
    isPublic: doc.isPublic,
    createdBy: doc.createdBy,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function queryPublicEvents(
  args: ValidatedEventLookupArgs,
): Promise<{ events: PublicCampusEvent[]; storageMode: StorageMode; timezone: string }> {
  const { db, mode } = await getDbIfAvailable();
  const now = new Date();

  let effectiveFrom = args.fromDate;
  let effectiveTo = args.toDate;
  if (args.timeline === 'upcoming' && !effectiveFrom) {
    effectiveFrom = now;
  } else if (args.timeline === 'past' && !effectiveTo) {
    effectiveTo = now;
  }

  if (db) {
    // Allowlisted projection and strict active + public filter
    const filter: Record<string, unknown> = {
      status: 'active',
      isPublic: true,
    };

    if (args.category) {
      filter.category = args.category;
    }

    if (effectiveFrom || effectiveTo) {
      const startRange: Record<string, Date> = {};
      if (effectiveFrom) {
        startRange.$gte = effectiveFrom;
      }
      if (effectiveTo) {
        startRange.$lte = effectiveTo;
      }
      filter.startAt = startRange;
    }

    if (args.searchText) {
      const safePattern = escapeRegex(args.searchText);
      filter.$or = [
        { title: { $regex: safePattern, $options: 'i' } },
        { description: { $regex: safePattern, $options: 'i' } },
        { venue: { $regex: safePattern, $options: 'i' } },
      ];
    }

    const docs = await db
      .collection<MongoEventDoc>(COLLECTIONS.events)
      .find(filter, {
        projection: {
          _id: 1,
          title: 1,
          description: 1,
          category: 1,
          startAt: 1,
          endAt: 1,
          venue: 1,
          status: 1,
          isPublic: 1,
        },
      })
      .sort({ startAt: args.timeline === 'past' ? -1 : 1 })
      .limit(args.limit)
      .toArray();

    return {
      events: docs.map((d) => toPublicEvent(d, args.timezone)),
      storageMode: mode,
      timezone: args.timezone,
    };
  }

  const lowerSearch = args.searchText?.toLowerCase() ?? '';
  let items = Array.from(memoryEvents.values()).filter(
    (e) => e.status === 'active' && e.isPublic === true,
  );

  if (args.category) {
    items = items.filter((e) => e.category === args.category);
  }
  if (effectiveFrom) {
    items = items.filter((e) => e.startAt.getTime() >= effectiveFrom.getTime());
  }
  if (effectiveTo) {
    items = items.filter((e) => e.startAt.getTime() <= effectiveTo.getTime());
  }
  if (lowerSearch) {
    items = items.filter(
      (e) =>
        e.title.toLowerCase().includes(lowerSearch) ||
        e.description.toLowerCase().includes(lowerSearch) ||
        e.venue.toLowerCase().includes(lowerSearch),
    );
  }

  items.sort((a, b) =>
    args.timeline === 'past'
      ? b.startAt.getTime() - a.startAt.getTime()
      : a.startAt.getTime() - b.startAt.getTime(),
  );

  return {
    events: items.slice(0, args.limit).map((d) => toPublicEvent(d, args.timezone)),
    storageMode: mode,
    timezone: args.timezone,
  };
}

export async function getPublicEventById(
  eventId: string,
  timezone = 'Asia/Kolkata',
): Promise<PublicCampusEvent> {
  const { db } = await getDbIfAvailable();

  if (db) {
    const doc = await db.collection<MongoEventDoc>(COLLECTIONS.events).findOne(
      { _id: eventId, status: 'active', isPublic: true },
      {
        projection: {
          _id: 1,
          title: 1,
          description: 1,
          category: 1,
          startAt: 1,
          endAt: 1,
          venue: 1,
          status: 1,
          isPublic: 1,
        },
      },
    );
    if (!doc) {
      throw new AppError('Campus event not found.', 404, 'EVENT_NOT_FOUND');
    }
    return toPublicEvent(doc, timezone);
  }

  const doc = memoryEvents.get(eventId);
  if (!doc || doc.status !== 'active' || !doc.isPublic) {
    throw new AppError('Campus event not found.', 404, 'EVENT_NOT_FOUND');
  }
  return toPublicEvent(doc, timezone);
}

export async function listAdminEvents(
  timezone = 'Asia/Kolkata',
): Promise<{ events: AdminCampusEvent[]; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();

  if (db) {
    const docs = await db
      .collection<MongoEventDoc>(COLLECTIONS.events)
      .find({})
      .sort({ startAt: -1 })
      .limit(100)
      .toArray();
    return {
      events: docs.map((d) => toAdminEvent(d, timezone)),
      storageMode: mode,
    };
  }

  const docs = Array.from(memoryEvents.values()).sort(
    (a, b) => b.startAt.getTime() - a.startAt.getTime(),
  );
  return {
    events: docs.map((d) => toAdminEvent(d, timezone)),
    storageMode: mode,
  };
}

export async function createAdminEvent(
  input: ValidatedEventCreateInput,
  adminId: string,
): Promise<{ event: AdminCampusEvent; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();
  const now = new Date();
  const doc: MongoEventDoc = {
    _id: `evt_${crypto.randomBytes(8).toString('hex')}`,
    title: input.title,
    description: input.description,
    category: input.category,
    startAt: input.startAt,
    endAt: input.endAt,
    venue: input.venue,
    status: input.status,
    isPublic: input.isPublic,
    createdBy: adminId,
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    await db.collection<MongoEventDoc>(COLLECTIONS.events).insertOne(doc);
  } else {
    memoryEvents.set(doc._id, doc);
  }

  return {
    event: toAdminEvent(doc),
    storageMode: mode,
  };
}

export async function updateAdminEvent(
  eventId: string,
  updates: ValidatedEventUpdateInput,
): Promise<{ event: AdminCampusEvent; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();
  const now = new Date();

  const existing = db
    ? await db.collection<MongoEventDoc>(COLLECTIONS.events).findOne({ _id: eventId })
    : memoryEvents.get(eventId) ?? null;

  if (!existing) {
    throw new AppError('Campus event not found.', 404, 'EVENT_NOT_FOUND');
  }

  const nextStart = updates.startAt ?? existing.startAt;
  const nextEnd =
    updates.endAt === null
      ? undefined
      : updates.endAt !== undefined
        ? updates.endAt
        : existing.endAt;

  if (nextEnd && nextEnd.getTime() <= nextStart.getTime()) {
    throw new AppError(
      'Event end date/time must be strictly after start date/time.',
      400,
      'INVALID_EVENT_RANGE',
    );
  }

  const nextDoc: MongoEventDoc = {
    ...existing,
    title: updates.title ?? existing.title,
    description: updates.description ?? existing.description,
    category: updates.category ?? existing.category,
    startAt: nextStart,
    endAt: nextEnd,
    venue: updates.venue ?? existing.venue,
    status: updates.status ?? existing.status,
    isPublic: updates.isPublic ?? existing.isPublic,
    updatedAt: now,
  };

  if (db) {
    const setFields: Partial<MongoEventDoc> = {
      title: nextDoc.title,
      description: nextDoc.description,
      category: nextDoc.category,
      startAt: nextDoc.startAt,
      venue: nextDoc.venue,
      status: nextDoc.status,
      isPublic: nextDoc.isPublic,
      updatedAt: now,
    };
    const updateOp: Record<string, unknown> = { $set: setFields };
    if (nextDoc.endAt) {
      setFields.endAt = nextDoc.endAt;
    } else {
      updateOp.$unset = { endAt: '' };
    }
    await db.collection<MongoEventDoc>(COLLECTIONS.events).updateOne({ _id: eventId }, updateOp);
  } else {
    memoryEvents.set(eventId, nextDoc);
  }

  return {
    event: toAdminEvent(nextDoc),
    storageMode: mode,
  };
}

export async function deleteAdminEvent(eventId: string): Promise<void> {
  const { db } = await getDbIfAvailable();

  if (db) {
    const res = await db.collection<MongoEventDoc>(COLLECTIONS.events).deleteOne({ _id: eventId });
    if (res.deletedCount === 0) {
      throw new AppError('Campus event not found.', 404, 'EVENT_NOT_FOUND');
    }
    return;
  }

  if (!memoryEvents.delete(eventId)) {
    throw new AppError('Campus event not found.', 404, 'EVENT_NOT_FOUND');
  }
}
