import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { getServerConfig } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type StudyPlanSchedule,
  type StudyPlannerInput,
} from '../../models/types.ts';
import type { StorageMode } from '../chat/conversationStore.ts';

export interface StoredStudyPlan {
  id: string;
  userId: string;
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
  createdAt: string;
  updatedAt: string;
}

interface MongoStudyPlanDoc {
  _id: string;
  userId: string;
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
  createdAt: Date;
  updatedAt: Date;
}

const memoryPlans = new Map<string, MongoStudyPlanDoc>();
let plannerIndexesEnsured = false;

async function getDbIfAvailable(): Promise<{ db: Db | null; mode: StorageMode }> {
  const db = await tryConnectToDatabase();
  if (!db) {
    return { db: null, mode: 'server_memory' };
  }
  if (!plannerIndexesEnsured) {
    try {
      await db
        .collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans)
        .createIndex({ userId: 1, updatedAt: -1 });
      plannerIndexesEnsured = true;
    } catch {
      return { db: null, mode: 'server_memory' };
    }
  }
  return { db, mode: 'mongodb' };
}

function toStoredStudyPlan(doc: MongoStudyPlanDoc): StoredStudyPlan {
  return {
    id: doc._id,
    userId: doc.userId,
    inputs: doc.inputs,
    schedule: doc.schedule,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listUserStudyPlans(
  userId: string,
): Promise<{ plans: StoredStudyPlan[]; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();

  if (db) {
    const docs = await db
      .collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans)
      .find({ userId })
      .sort({ updatedAt: -1 })
      .limit(50)
      .toArray();
    return {
      plans: docs.map(toStoredStudyPlan),
      storageMode: mode,
    };
  }

  const docs = Array.from(memoryPlans.values())
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  return {
    plans: docs.map(toStoredStudyPlan),
    storageMode: mode,
  };
}

export async function getOwnedStudyPlan(
  planId: string,
  userId: string,
): Promise<{ plan: StoredStudyPlan; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();

  if (db) {
    const doc = await db
      .collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans)
      .findOne({ _id: planId });
    if (!doc) {
      throw new AppError('Study plan not found.', 404, 'PLAN_NOT_FOUND');
    }
    if (doc.userId !== userId) {
      throw new AppError('You do not have access to this study plan.', 403, 'FORBIDDEN');
    }
    return { plan: toStoredStudyPlan(doc), storageMode: mode };
  }

  const doc = memoryPlans.get(planId);
  if (!doc) {
    throw new AppError('Study plan not found.', 404, 'PLAN_NOT_FOUND');
  }
  if (doc.userId !== userId) {
    throw new AppError('You do not have access to this study plan.', 403, 'FORBIDDEN');
  }
  return { plan: toStoredStudyPlan(doc), storageMode: mode };
}

export async function createUserStudyPlan(params: {
  userId: string;
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
}): Promise<{ plan: StoredStudyPlan; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();
  const now = new Date();
  const doc: MongoStudyPlanDoc = {
    _id: `plan_${crypto.randomBytes(8).toString('hex')}`,
    userId: params.userId,
    inputs: params.inputs,
    schedule: params.schedule,
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    await db.collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans).insertOne(doc);
  } else {
    memoryPlans.set(doc._id, doc);
  }

  return { plan: toStoredStudyPlan(doc), storageMode: mode };
}

export async function updateOwnedStudyPlan(params: {
  planId: string;
  userId: string;
  schedule: StudyPlanSchedule;
  inputs?: StudyPlannerInput;
}): Promise<{ plan: StoredStudyPlan; storageMode: StorageMode }> {
  const { db, mode } = await getDbIfAvailable();
  const now = new Date();

  if (db) {
    const existing = await db
      .collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans)
      .findOne({ _id: params.planId });
    if (!existing) {
      throw new AppError('Study plan not found.', 404, 'PLAN_NOT_FOUND');
    }
    if (existing.userId !== params.userId) {
      throw new AppError('You do not have access to this study plan.', 403, 'FORBIDDEN');
    }

    const updatedInputs = params.inputs ?? existing.inputs;
    await db.collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans).updateOne(
      { _id: params.planId, userId: params.userId },
      {
        $set: {
          schedule: params.schedule,
          inputs: updatedInputs,
          updatedAt: now,
        },
      },
    );

    return {
      plan: toStoredStudyPlan({
        ...existing,
        inputs: updatedInputs,
        schedule: params.schedule,
        updatedAt: now,
      }),
      storageMode: mode,
    };
  }

  const existing = memoryPlans.get(params.planId);
  if (!existing) {
    throw new AppError('Study plan not found.', 404, 'PLAN_NOT_FOUND');
  }
  if (existing.userId !== params.userId) {
    throw new AppError('You do not have access to this study plan.', 403, 'FORBIDDEN');
  }

  existing.schedule = params.schedule;
  if (params.inputs) {
    existing.inputs = params.inputs;
  }
  existing.updatedAt = now;

  return { plan: toStoredStudyPlan(existing), storageMode: mode };
}

export async function deleteOwnedStudyPlan(planId: string, userId: string): Promise<void> {
  const { db } = await getDbIfAvailable();

  if (db) {
    const existing = await db
      .collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans)
      .findOne({ _id: planId });
    if (!existing) {
      throw new AppError('Study plan not found.', 404, 'PLAN_NOT_FOUND');
    }
    if (existing.userId !== userId) {
      throw new AppError('You do not have access to this study plan.', 403, 'FORBIDDEN');
    }
    await db
      .collection<MongoStudyPlanDoc>(COLLECTIONS.studyPlans)
      .deleteOne({ _id: planId, userId });
    return;
  }

  const existing = memoryPlans.get(planId);
  if (!existing) {
    throw new AppError('Study plan not found.', 404, 'PLAN_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw new AppError('You do not have access to this study plan.', 403, 'FORBIDDEN');
  }
  memoryPlans.delete(planId);
}
