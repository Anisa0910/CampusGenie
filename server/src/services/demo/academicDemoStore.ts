import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { tryConnectToDatabase } from '../../config/database.ts';
import { getServerConfig } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  COLLECTIONS,
  type AnnouncementDocument,
  type CourseDocument,
  type SemesterDocument,
  type StudentCourse,
  type StudentSemester,
  type SubjectDocument,
  type TimetableDocument,
  type UserDocument,
} from '../../models/types.ts';
import {
  createStudentUser,
  findUserByEmail,
  hashPassword,
} from '../auth/userStore.ts';
import {
  buildDemoAcademicDataset,
  DEMO_LOGIN_PROFILES,
  DEMO_STUDENT_PROFILES,
} from './demoAcademicData.ts';

export type DemoStorageMode = 'mongodb' | 'server_memory';

const memoryCourses = new Map<string, CourseDocument>();
const memorySemesters = new Map<string, SemesterDocument>();
const memorySubjects = new Map<string, SubjectDocument>();
const memoryTimetables = new Map<string, TimetableDocument>();
const memoryDemoNotices = new Map<string, AnnouncementDocument>();

let indexesEnsured = false;
let academicMemorySeeded = false;

async function getDbIfAvailable(): Promise<{ db: Db | null; mode: DemoStorageMode }> {
  const db = await tryConnectToDatabase();
  if (!db) {
    return { db: null, mode: 'server_memory' };
  }

  if (!indexesEnsured) {
    try {
      await Promise.all([
        db.collection<CourseDocument>(COLLECTIONS.courses).createIndex({ code: 1 }, { unique: true }),
        db
          .collection<SemesterDocument>(COLLECTIONS.semesters)
          .createIndex({ courseCode: 1, semesterNumber: 1 }, { unique: true }),
        db
          .collection<SubjectDocument>(COLLECTIONS.subjects)
          .createIndex({ courseCode: 1, semesterNumber: 1, code: 1 }, { unique: true }),
        db
          .collection<TimetableDocument>(COLLECTIONS.timetables)
          .createIndex({ courseCode: 1, semesterNumber: 1 }, { unique: true }),
        db
          .collection<AnnouncementDocument>(COLLECTIONS.announcements)
          .createIndex({ isDemoData: 1, courseCode: 1, semesterNumber: 1 }),
      ]);
      indexesEnsured = true;
    } catch {
      return { db: null, mode: 'server_memory' };
    }
  }

  return { db, mode: 'mongodb' };
}

export interface AcademicSeedReport {
  storageMode: DemoStorageMode;
  inserted: {
    courses: number;
    semesters: number;
    subjects: number;
    timetables: number;
    notices: number;
  };
  skippedExisting: {
    courses: number;
    semesters: number;
    subjects: number;
    timetables: number;
    notices: number;
  };
}

export async function seedDemoAcademicData(): Promise<AcademicSeedReport> {
  const dataset = buildDemoAcademicDataset();
  const { db, mode } = await getDbIfAvailable();

  const inserted = { courses: 0, semesters: 0, subjects: 0, timetables: 0, notices: 0 };
  const skippedExisting = { courses: 0, semesters: 0, subjects: 0, timetables: 0, notices: 0 };

  if (db) {
    const upsertInsertOnly = async <T extends { _id?: string }>(
      collectionName: string,
      docs: T[],
      key: keyof typeof inserted,
    ) => {
      const col = db.collection<T>(collectionName);
      for (const doc of docs) {
        if (!doc._id) continue;
        // $setOnInsert guarantees existing records (real or previously seeded) are NEVER overwritten
        const res = await col.updateOne(
          { _id: doc._id } as never,
          { $setOnInsert: doc } as never,
          { upsert: true },
        );
        if (res.upsertedCount > 0) {
          inserted[key] += 1;
        } else {
          skippedExisting[key] += 1;
        }
      }
    };

    await upsertInsertOnly(COLLECTIONS.courses, dataset.courses, 'courses');
    await upsertInsertOnly(COLLECTIONS.semesters, dataset.semesters, 'semesters');
    await upsertInsertOnly(COLLECTIONS.subjects, dataset.subjects, 'subjects');
    await upsertInsertOnly(COLLECTIONS.timetables, dataset.timetables, 'timetables');
    await upsertInsertOnly(COLLECTIONS.announcements, dataset.notices, 'notices');

    return { storageMode: mode, inserted, skippedExisting };
  }

  for (const c of dataset.courses) {
    if (memoryCourses.has(c._id)) skippedExisting.courses += 1;
    else {
      memoryCourses.set(c._id, c);
      inserted.courses += 1;
    }
  }
  for (const s of dataset.semesters) {
    if (memorySemesters.has(s._id)) skippedExisting.semesters += 1;
    else {
      memorySemesters.set(s._id, s);
      inserted.semesters += 1;
    }
  }
  for (const subj of dataset.subjects) {
    if (memorySubjects.has(subj._id)) skippedExisting.subjects += 1;
    else {
      memorySubjects.set(subj._id, subj);
      inserted.subjects += 1;
    }
  }
  for (const tt of dataset.timetables) {
    if (memoryTimetables.has(tt._id)) skippedExisting.timetables += 1;
    else {
      memoryTimetables.set(tt._id, tt);
      inserted.timetables += 1;
    }
  }
  for (const n of dataset.notices) {
    if (!n._id) continue;
    if (memoryDemoNotices.has(n._id)) skippedExisting.notices += 1;
    else {
      memoryDemoNotices.set(n._id, n);
      inserted.notices += 1;
    }
  }
  academicMemorySeeded = true;

  return { storageMode: mode, inserted, skippedExisting };
}

export interface DemoAccountSeedReport {
  created: string[];
  skippedExisting: string[];
  resetPasswords: string[];
  blockedRealAccounts: string[];
}

export async function seedDemoStudentAccounts(params: {
  password: string;
  resetExistingDemoPasswords?: boolean;
}): Promise<DemoAccountSeedReport> {
  const password = params.password;
  if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new AppError(
      'Demo student password must be at least 8 characters and include a letter and a number.',
      400,
      'INVALID_DEMO_PASSWORD',
    );
  }

  const report: DemoAccountSeedReport = {
    created: [],
    skippedExisting: [],
    resetPasswords: [],
    blockedRealAccounts: [],
  };

  for (const profile of DEMO_STUDENT_PROFILES) {
    const existing = await findUserByEmail(profile.email);
    if (existing) {
      if (!existing.isDemoAccount) {
        // Safety guard: NEVER touch real user accounts
        report.blockedRealAccounts.push(profile.email);
        continue;
      }
      if (params.resetExistingDemoPasswords) {
        const { db } = await getDbIfAvailable();
        const { salt, hash } = hashPassword(password);
        const now = new Date();
        if (db) {
          await db.collection(COLLECTIONS.users).updateOne(
            { _id: existing._id, isDemoAccount: true } as never,
            {
              $set: { passwordHash: hash, passwordSalt: salt, updatedAt: now },
              $inc: { tokenVersion: 1 },
            } as never,
          );
        } else {
          existing.passwordHash = hash;
          existing.passwordSalt = salt;
          existing.tokenVersion += 1;
          existing.updatedAt = now;
        }
        report.resetPasswords.push(profile.email);
      } else {
        report.skippedExisting.push(profile.email);
      }
      continue;
    }

    await createStudentUser({
      fullName: profile.fullName,
      email: profile.email,
      password,
      course: profile.course,
      semester: profile.semester,
      isDemoAccount: true,
    });
    report.created.push(profile.email);
  }

  return report;
}

export async function ensureDemoLoginAccount(profileId: string): Promise<UserDocument> {
  const profile = DEMO_LOGIN_PROFILES.find((entry) => entry.id === profileId);
  if (!profile) {
    throw new AppError('Selected demo profile was not found.', 404, 'DEMO_PROFILE_NOT_FOUND');
  }

  const existing = await findUserByEmail(profile.email);
  if (existing) {
    if (!existing.isDemoAccount) {
      throw new AppError(
        'This profile cannot be accessed via demo login.',
        403,
        'DEMO_LOGIN_BLOCKED',
      );
    }
    return existing;
  }

  const configuredPassword = process.env.DEMO_STUDENT_PASSWORD?.trim();
  const initialSecret =
    configuredPassword && configuredPassword.length >= 8
      ? configuredPassword
      : crypto.randomBytes(32).toString('base64url');

  const { user } = await createStudentUser({
    fullName: profile.fullName,
    email: profile.email,
    password: initialSecret,
    course: profile.course,
    semester: profile.semester,
    isDemoAccount: true,
  });

  return user;
}

export async function ensureFeaturedDemoAccounts(): Promise<{
  ready: number;
  blockedRealAccounts: string[];
}> {
  let ready = 0;
  const blockedRealAccounts: string[] = [];

  for (const profile of DEMO_LOGIN_PROFILES) {
    try {
      await ensureDemoLoginAccount(profile.id);
      ready += 1;
    } catch (err) {
      if (err instanceof AppError && err.code === 'DEMO_LOGIN_BLOCKED') {
        blockedRealAccounts.push(profile.id);
      } else {
        throw err;
      }
    }
  }

  return { ready, blockedRealAccounts };
}

async function ensureMemorySeeded(): Promise<void> {
  if (!getServerConfig().mongodbUri && !academicMemorySeeded) {
    await seedDemoAcademicData();
  }
}

export async function getDemoDataCounts(): Promise<{
  storageMode: DemoStorageMode;
  courses: number;
  semesters: number;
  subjects: number;
  timetables: number;
  demoNotices: number;
  demoAccountsProvisioned: number;
  demoProfilesAvailable: Array<{
    fullName: string;
    email: string;
    course: StudentCourse;
    semester: StudentSemester;
    provisioned: boolean;
  }>;
}> {
  await ensureMemorySeeded();
  const { db, mode } = await getDbIfAvailable();

  let courses = 0;
  let semesters = 0;
  let subjects = 0;
  let timetables = 0;
  let demoNotices = 0;

  if (db) {
    [courses, semesters, subjects, timetables, demoNotices] = await Promise.all([
      db.collection(COLLECTIONS.courses).countDocuments({ isDemoData: true }),
      db.collection(COLLECTIONS.semesters).countDocuments({ isDemoData: true }),
      db.collection(COLLECTIONS.subjects).countDocuments({ isDemoData: true }),
      db.collection(COLLECTIONS.timetables).countDocuments({ isDemoData: true }),
      db.collection(COLLECTIONS.announcements).countDocuments({ isDemoData: true }),
    ]);
  } else {
    courses = memoryCourses.size;
    semesters = memorySemesters.size;
    subjects = memorySubjects.size;
    timetables = memoryTimetables.size;
    demoNotices = memoryDemoNotices.size;
  }

  const demoProfilesAvailable = [];
  let demoAccountsProvisioned = 0;
  for (const profile of DEMO_STUDENT_PROFILES) {
    const existing = await findUserByEmail(profile.email);
    const provisioned = Boolean(existing && existing.isDemoAccount);
    if (provisioned) demoAccountsProvisioned += 1;
    demoProfilesAvailable.push({
      ...profile,
      provisioned,
    });
  }

  return {
    storageMode: mode,
    courses,
    semesters,
    subjects,
    timetables,
    demoNotices,
    demoAccountsProvisioned,
    demoProfilesAvailable,
  };
}

export async function listDemoCourses(): Promise<CourseDocument[]> {
  await ensureMemorySeeded();
  const { db } = await getDbIfAvailable();
  if (db) {
    return db
      .collection<CourseDocument>(COLLECTIONS.courses)
      .find({})
      .sort({ code: 1 })
      .toArray();
  }
  return [...memoryCourses.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export async function listDemoSemesters(courseCode?: StudentCourse): Promise<SemesterDocument[]> {
  await ensureMemorySeeded();
  const { db } = await getDbIfAvailable();
  if (db) {
    const filter = courseCode ? { courseCode } : {};
    return db
      .collection<SemesterDocument>(COLLECTIONS.semesters)
      .find(filter)
      .sort({ courseCode: 1, semesterNumber: 1 })
      .toArray();
  }
  return [...memorySemesters.values()]
    .filter((s) => (!courseCode ? true : s.courseCode === courseCode))
    .sort((a, b) =>
      a.courseCode === b.courseCode
        ? a.semesterNumber - b.semesterNumber
        : a.courseCode.localeCompare(b.courseCode),
    );
}

export async function listDemoSubjects(filter?: {
  courseCode?: StudentCourse;
  semesterNumber?: StudentSemester;
  query?: string;
}): Promise<SubjectDocument[]> {
  await ensureMemorySeeded();
  const { db } = await getDbIfAvailable();
  let items: SubjectDocument[];

  if (db) {
    const mongoFilter: Record<string, unknown> = {};
    if (filter?.courseCode) mongoFilter.courseCode = filter.courseCode;
    if (filter?.semesterNumber) mongoFilter.semesterNumber = filter.semesterNumber;
    items = await db
      .collection<SubjectDocument>(COLLECTIONS.subjects)
      .find(mongoFilter)
      .sort({ courseCode: 1, semesterNumber: 1, code: 1 })
      .toArray();
  } else {
    items = [...memorySubjects.values()]
      .filter((s) => (!filter?.courseCode ? true : s.courseCode === filter.courseCode))
      .filter((s) => (!filter?.semesterNumber ? true : s.semesterNumber === filter.semesterNumber))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  const q = filter?.query?.trim().toLowerCase();
  if (!q) {
    return items;
  }

  return items.filter((subj) => {
    const haystack = [
      subj.code,
      subj.name,
      subj.description,
      ...subj.units.map((u) => `${u.title} ${u.topics.join(' ')}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export async function getDemoTimetable(
  courseCode: StudentCourse,
  semesterNumber: StudentSemester,
): Promise<TimetableDocument | null> {
  await ensureMemorySeeded();
  const { db } = await getDbIfAvailable();
  if (db) {
    return (
      (await db
        .collection<TimetableDocument>(COLLECTIONS.timetables)
        .findOne({ courseCode, semesterNumber })) ?? null
    );
  }
  return memoryTimetables.get(`tt_${courseCode}_${semesterNumber}`) ?? null;
}

export async function listDemoNotices(filter?: {
  courseCode?: StudentCourse;
  semesterNumber?: StudentSemester;
}): Promise<AnnouncementDocument[]> {
  await ensureMemorySeeded();
  const { db } = await getDbIfAvailable();
  let all: AnnouncementDocument[];

  if (db) {
    all = await db
      .collection<AnnouncementDocument>(COLLECTIONS.announcements)
      .find({ status: 'active' })
      .sort({ publishAt: -1 })
      .toArray();
  } else {
    all = [...memoryDemoNotices.values()]
      .filter((n) => n.status === 'active')
      .sort((a, b) => b.publishAt.getTime() - a.publishAt.getTime());
  }

  if (!filter?.courseCode) {
    return all;
  }

  return all.filter((n) => {
    const matchesCourse = !n.courseCode || n.courseCode === 'ALL' || n.courseCode === filter.courseCode;
    const matchesSem =
      !filter.semesterNumber ||
      !n.semesterNumber ||
      n.semesterNumber === filter.semesterNumber;
    return matchesCourse && matchesSem;
  });
}

export async function getStudentAcademicBundle(
  courseCode: StudentCourse,
  semesterNumber: StudentSemester,
) {
  const [courses, semesters, subjects, timetable, notices] = await Promise.all([
    listDemoCourses(),
    listDemoSemesters(courseCode),
    listDemoSubjects({ courseCode, semesterNumber }),
    getDemoTimetable(courseCode, semesterNumber),
    listDemoNotices({ courseCode, semesterNumber }),
  ]);

  return {
    demoLabel: 'DEMO DATA' as const,
    disclaimer:
      'DEMO DATA — Sample record generated for hackathon demonstration. Not official university information.',
    course: courses.find((c) => c.code === courseCode) ?? null,
    semester: semesters.find((s) => s.semesterNumber === semesterNumber) ?? null,
    subjects,
    timetable,
    notices,
  };
}
