import { Router, type NextFunction, type Response } from 'express';
import { AppError } from '../middleware/errorHandler.ts';
import { requireSession, type AuthenticatedRequest } from '../middleware/session.ts';
import type { StudentCourse, StudentSemester } from '../models/types.ts';
import {
  getDemoTimetable,
  getStudentAcademicBundle,
  listDemoCourses,
  listDemoNotices,
  listDemoSemesters,
  listDemoSubjects,
} from '../services/demo/academicDemoStore.ts';
import { DEMO_DATA_DISCLAIMER, DEMO_DATA_LABEL } from '../services/demo/demoAcademicData.ts';

const academicRouter = Router();

function parseCourse(raw: unknown): StudentCourse | undefined {
  if (typeof raw !== 'string') return undefined;
  const upper = raw.trim().toUpperCase();
  if (upper === 'BCA' || upper === 'BBA' || upper === 'MCA') {
    return upper;
  }
  return undefined;
}

function parseSemester(raw: unknown): StudentSemester | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 1 && num <= 6) {
    return num as StudentSemester;
  }
  return undefined;
}

// All academic curriculum endpoints require an authenticated student session
academicRouter.use('/academic', requireSession);

academicRouter.get('/academic/courses', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const courses = await listDemoCourses();
    res.status(200).json({ demoLabel: DEMO_DATA_LABEL, disclaimer: DEMO_DATA_DISCLAIMER, courses });
  } catch (err) {
    next(err);
  }
});

academicRouter.get(
  '/academic/courses/:course/semesters',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const course = parseCourse(req.params.course);
      if (!course) {
        throw new AppError('Invalid course code. Allowed values: BCA, BBA, MCA.', 400, 'INVALID_COURSE');
      }
      const semesters = await listDemoSemesters(course);
      res.status(200).json({ demoLabel: DEMO_DATA_LABEL, disclaimer: DEMO_DATA_DISCLAIMER, course, semesters });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.get(
  '/academic/my-curriculum',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.sessionUser;
      if (!user) {
        throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
      }
      const bundle = await getStudentAcademicBundle(user.course, user.semester);
      res.status(200).json(bundle);
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.get(
  '/academic/subjects',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const course = parseCourse(req.query.course);
      const semester = parseSemester(req.query.semester);
      const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
      if (req.query.course !== undefined && !course) {
        throw new AppError('Invalid course code. Allowed values: BCA, BBA, MCA.', 400, 'INVALID_COURSE');
      }
      if (req.query.semester !== undefined && !semester) {
        throw new AppError('Invalid semester. Allowed values: 1–6.', 400, 'INVALID_SEMESTER');
      }
      const subjects = await listDemoSubjects({
        courseCode: course,
        semesterNumber: semester,
        query,
      });
      res.status(200).json({ demoLabel: DEMO_DATA_LABEL, disclaimer: DEMO_DATA_DISCLAIMER, subjects });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.get(
  '/academic/timetables',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.sessionUser;
      const course = parseCourse(req.query.course) ?? user?.course;
      const semester = parseSemester(req.query.semester) ?? user?.semester;
      if (!course || !semester) {
        throw new AppError('Course and semester are required.', 400, 'INVALID_TIMETABLE_QUERY');
      }
      const timetable = await getDemoTimetable(course, semester);
      res.status(200).json({ demoLabel: DEMO_DATA_LABEL, disclaimer: DEMO_DATA_DISCLAIMER, timetable });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.get(
  '/academic/notices',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.sessionUser;
      const course = parseCourse(req.query.course) ?? user?.course;
      const semester = parseSemester(req.query.semester) ?? user?.semester;
      const notices = await listDemoNotices({
        courseCode: course,
        semesterNumber: semester,
      });
      res.status(200).json({ demoLabel: DEMO_DATA_LABEL, disclaimer: DEMO_DATA_DISCLAIMER, notices });
    } catch (err) {
      next(err);
    }
  },
);

export default academicRouter;
