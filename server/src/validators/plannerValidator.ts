import crypto from 'node:crypto';
import { AppError } from '../middleware/errorHandler.ts';
import type {
  PlannerAvailabilitySlot,
  PlannerSubjectInput,
  PlannerWeekday,
  StudyDaySchedule,
  StudyPlanSchedule,
  StudyPlannerInput,
  StudySessionItem,
  SubjectPriority,
} from '../models/types.ts';

export const VALID_WEEKDAYS: readonly PlannerWeekday[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const WEEKDAY_MAP = new Map<string, PlannerWeekday>(
  VALID_WEEKDAYS.map((d) => [d.toLowerCase(), d]),
);

const VALID_PRIORITIES = new Set<SubjectPriority>(['High', 'Medium', 'Low']);
const VALID_LANGUAGES = new Set(['en', 'hi', 'kn']);

export function sanitizePlainText(value: unknown, maxLength = 160): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return false;
  }
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 80 || /[^A-Za-z0-9_/+.-]/.test(tz)) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeString(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return null;
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function parseTimeToMinutes(timeStr: string): number {
  const normalized = normalizeTimeString(timeStr);
  if (!normalized) {
    return -1;
  }
  const [h, m] = normalized.split(':').map(Number);
  return h * 60 + m;
}

export function normalizeWeekday(raw: unknown): PlannerWeekday | null {
  if (typeof raw !== 'string') {
    return null;
  }
  return WEEKDAY_MAP.get(raw.trim().toLowerCase()) ?? null;
}

export function validatePlannerId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !/^plan_[a-f0-9]{16}$/.test(rawId.trim())) {
    throw new AppError('Invalid study plan identifier.', 400, 'INVALID_PLAN_ID');
  }
  return rawId.trim();
}

export function validatePlannerInput(body: unknown): StudyPlannerInput {
  if (!body || typeof body !== 'object') {
    throw new AppError('Study planner request body must be a JSON object.', 400, 'INVALID_BODY');
  }

  const payload = body as Record<string, unknown>;

  if (!Array.isArray(payload.subjects) || payload.subjects.length === 0) {
    throw new AppError(
      'Add at least one subject before generating a study plan.',
      400,
      'MISSING_SUBJECTS',
    );
  }
  if (payload.subjects.length > 12) {
    throw new AppError('You can schedule up to 12 subjects per weekly plan.', 400, 'TOO_MANY_SUBJECTS');
  }

  const subjects: PlannerSubjectInput[] = [];
  const seenSubjects = new Set<string>();
  for (const item of payload.subjects) {
    if (!item || typeof item !== 'object') {
      throw new AppError('Each subject entry must be an object.', 400, 'INVALID_SUBJECT');
    }
    const obj = item as Record<string, unknown>;
    const subjectName = sanitizePlainText(obj.subject, 80);
    if (!subjectName) {
      throw new AppError('Every subject row must include a subject name.', 400, 'EMPTY_SUBJECT_NAME');
    }
    const key = subjectName.toLowerCase();
    if (seenSubjects.has(key)) {
      throw new AppError(`Duplicate subject "${subjectName}".`, 400, 'DUPLICATE_SUBJECT');
    }
    seenSubjects.add(key);

    const topics = sanitizePlainText(obj.topics ?? '', 240);
    const rawPriority = typeof obj.priority === 'string' ? obj.priority.trim() : 'Medium';
    const priority: SubjectPriority = VALID_PRIORITIES.has(rawPriority as SubjectPriority)
      ? (rawPriority as SubjectPriority)
      : 'Medium';

    let examDate: string | undefined;
    if (typeof obj.examDate === 'string' && obj.examDate.trim()) {
      const cleanDate = obj.examDate.trim();
      if (!isValidIsoDate(cleanDate)) {
        throw new AppError(
          `Exam date for "${subjectName}" must be a valid YYYY-MM-DD date.`,
          400,
          'INVALID_EXAM_DATE',
        );
      }
      examDate = cleanDate;
    }

    subjects.push({ subject: subjectName, topics, priority, examDate });
  }

  if (!Array.isArray(payload.availableDays) || payload.availableDays.length === 0) {
    throw new AppError(
      'Select at least one available study day.',
      400,
      'MISSING_AVAILABLE_DAYS',
    );
  }

  const availableDaysSet = new Set<PlannerWeekday>();
  for (const d of payload.availableDays) {
    const normalized = normalizeWeekday(d);
    if (!normalized) {
      throw new AppError(`Invalid weekday "${String(d)}".`, 400, 'INVALID_WEEKDAY');
    }
    availableDaysSet.add(normalized);
  }
  const availableDays = VALID_WEEKDAYS.filter((d) => availableDaysSet.has(d));

  if (!Array.isArray(payload.availableSlots) || payload.availableSlots.length === 0) {
    throw new AppError(
      'Add at least one available study time slot.',
      400,
      'NO_AVAILABLE_SLOTS',
    );
  }
  if (payload.availableSlots.length > 21) {
    throw new AppError('Too many availability slots (maximum 21).', 400, 'TOO_MANY_SLOTS');
  }

  const sessionDuration = Number(payload.sessionDurationMinutes);
  if (!Number.isInteger(sessionDuration) || sessionDuration < 20 || sessionDuration > 180) {
    throw new AppError(
      'Preferred session duration must be between 20 and 180 minutes.',
      400,
      'INVALID_SESSION_DURATION',
    );
  }

  const breakDuration = Number(payload.breakDurationMinutes);
  if (!Number.isInteger(breakDuration) || breakDuration < 0 || breakDuration > 60) {
    throw new AppError(
      'Break duration must be between 0 and 60 minutes.',
      400,
      'INVALID_BREAK_DURATION',
    );
  }

  const availableSlots: PlannerAvailabilitySlot[] = [];
  const windowsByDay = new Map<PlannerWeekday, Array<{ start: number; end: number }>>();
  for (const day of availableDays) {
    windowsByDay.set(day, []);
  }

  let hasUsableSlot = false;
  for (const rawSlot of payload.availableSlots) {
    if (!rawSlot || typeof rawSlot !== 'object') {
      throw new AppError('Each availability slot must be an object.', 400, 'INVALID_SLOT');
    }
    const slotObj = rawSlot as Record<string, unknown>;
    const startTime = normalizeTimeString(slotObj.startTime);
    const endTime = normalizeTimeString(slotObj.endTime);
    if (!startTime || !endTime) {
      throw new AppError(
        'Each availability slot must include valid HH:MM start and end times.',
        400,
        'INVALID_SLOT_TIME',
      );
    }

    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (endMin <= startMin) {
      throw new AppError(
        `Availability slot ${startTime}–${endTime} must end after it starts.`,
        400,
        'INVALID_SLOT_RANGE',
      );
    }

    const rawDays = Array.isArray(slotObj.days) && slotObj.days.length > 0
      ? slotObj.days
      : availableDays;

    const slotDaysSet = new Set<PlannerWeekday>();
    for (const d of rawDays) {
      const normalized = normalizeWeekday(d);
      if (!normalized) {
        throw new AppError(`Invalid weekday "${String(d)}" in time slot.`, 400, 'INVALID_WEEKDAY');
      }
      if (availableDaysSet.has(normalized)) {
        slotDaysSet.add(normalized);
      }
    }

    if (slotDaysSet.size === 0) {
      continue;
    }

    const slotDays = VALID_WEEKDAYS.filter((d) => slotDaysSet.has(d));
    for (const day of slotDays) {
      const existing = windowsByDay.get(day) ?? [];
      for (const prev of existing) {
        if (startMin < prev.end && endMin > prev.start) {
          throw new AppError(
            `Overlapping availability time slots detected on ${day}.`,
            400,
            'OVERLAPPING_AVAILABILITY_SLOTS',
          );
        }
      }
      existing.push({ start: startMin, end: endMin });
      windowsByDay.set(day, existing);
      if (endMin - startMin >= sessionDuration) {
        hasUsableSlot = true;
      }
    }

    availableSlots.push({ days: slotDays, startTime, endTime });
  }

  if (availableSlots.length === 0) {
    throw new AppError(
      'At least one availability slot must match your selected study days.',
      400,
      'NO_AVAILABLE_SLOTS',
    );
  }

  if (!hasUsableSlot) {
    throw new AppError(
      `No available time slot is long enough for a ${sessionDuration}-minute study session.`,
      400,
      'SLOT_SHORTER_THAN_SESSION',
    );
  }

  const weekStarting = typeof payload.weekStarting === 'string' ? payload.weekStarting.trim() : '';
  if (!isValidIsoDate(weekStarting)) {
    throw new AppError(
      'Week starting date must be a valid YYYY-MM-DD date.',
      400,
      'INVALID_WEEK_STARTING_DATE',
    );
  }

  const timezone =
    typeof payload.timezone === 'string' && payload.timezone.trim()
      ? payload.timezone.trim()
      : 'Asia/Kolkata';

  if (!isValidTimeZone(timezone)) {
    throw new AppError(`Invalid timezone "${timezone}".`, 400, 'INVALID_TIMEZONE');
  }

  const language =
    typeof payload.language === 'string' && VALID_LANGUAGES.has(payload.language)
      ? (payload.language as 'en' | 'hi' | 'kn')
      : 'en';

  return {
    subjects,
    availableDays,
    availableSlots,
    sessionDurationMinutes: sessionDuration,
    breakDurationMinutes: breakDuration,
    weekStarting,
    timezone,
    language,
  };
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function generateSessionId(): string {
  return `ses_${crypto.randomBytes(6).toString('hex')}`;
}

export function validateAndNormalizeSchedule(
  rawJsonOrObject: string | Record<string, unknown>,
  inputs: StudyPlannerInput,
): StudyPlanSchedule {
  let parsed: unknown;
  if (typeof rawJsonOrObject === 'string') {
    const cleaned = stripMarkdownFences(rawJsonOrObject);
    if (!cleaned) {
      throw new AppError('AI returned an empty study plan response.', 502, 'PLANNER_EMPTY_RESPONSE');
    }
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new AppError('AI returned malformed JSON for the study plan.', 502, 'PLANNER_INVALID_JSON');
    }
  } else {
    parsed = rawJsonOrObject;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('Study plan payload must be a JSON object.', 502, 'PLANNER_INVALID_STRUCTURE');
  }

  const obj = parsed as Record<string, unknown>;
  const planTitle = sanitizePlainText(obj.planTitle, 100) || 'Personalized Weekly Study Plan';

  const assumptions: string[] = Array.isArray(obj.assumptions)
    ? obj.assumptions
        .map((a) => sanitizePlainText(a, 220))
        .filter((a) => a.length > 0)
        .slice(0, 8)
    : [];

  if (!Array.isArray(obj.days) || obj.days.length === 0) {
    throw new AppError('Study plan must contain a non-empty days array.', 502, 'PLANNER_NO_DAYS');
  }

  // Build allowed day -> slot intervals map
  const allowedWindows = new Map<PlannerWeekday, Array<{ start: number; end: number }>>();
  for (const day of inputs.availableDays) {
    allowedWindows.set(day, []);
  }
  for (const slot of inputs.availableSlots) {
    const startMin = parseTimeToMinutes(slot.startTime);
    const endMin = parseTimeToMinutes(slot.endTime);
    for (const day of slot.days) {
      const list = allowedWindows.get(day);
      if (list) {
        list.push({ start: startMin, end: endMin });
      }
    }
  }

  const sessionsByDay = new Map<PlannerWeekday, StudySessionItem[]>();
  for (const day of VALID_WEEKDAYS) {
    sessionsByDay.set(day, []);
  }

  let totalSessions = 0;

  for (const rawDay of obj.days) {
    if (!rawDay || typeof rawDay !== 'object') {
      throw new AppError('Each day entry in the study plan must be an object.', 502, 'PLANNER_INVALID_DAY');
    }
    const dayObj = rawDay as Record<string, unknown>;
    const day = normalizeWeekday(dayObj.day);
    if (!day) {
      throw new AppError(`Invalid weekday "${String(dayObj.day)}" in generated plan.`, 502, 'PLANNER_INVALID_DAY');
    }

    if (!Array.isArray(dayObj.sessions)) {
      throw new AppError(`Missing sessions array for ${day}.`, 502, 'PLANNER_INVALID_SESSIONS');
    }

    if (dayObj.sessions.length > 0 && !allowedWindows.has(day)) {
      throw new AppError(
        `Generated schedule placed sessions on ${day}, which is not in your available days.`,
        502,
        'PLANNER_UNAVAILABLE_DAY',
      );
    }

    const dayWindows = allowedWindows.get(day) ?? [];
    const targetList = sessionsByDay.get(day) ?? [];

    for (const rawSess of dayObj.sessions) {
      if (!rawSess || typeof rawSess !== 'object') {
        throw new AppError(`Invalid session object on ${day}.`, 502, 'PLANNER_INVALID_SESSION');
      }
      const s = rawSess as Record<string, unknown>;
      const startTime = normalizeTimeString(s.startTime);
      const endTime = normalizeTimeString(s.endTime);
      if (!startTime || !endTime) {
        throw new AppError(
          `Invalid startTime or endTime format on ${day}.`,
          502,
          'PLANNER_INVALID_TIME',
        );
      }

      const startMin = parseTimeToMinutes(startTime);
      const endMin = parseTimeToMinutes(endTime);
      if (endMin <= startMin) {
        throw new AppError(
          `Session endTime (${endTime}) must be after startTime (${startTime}) on ${day}.`,
          502,
          'PLANNER_INVALID_TIME_ORDER',
        );
      }

      const durationMin = endMin - startMin;
      if (durationMin < 15 || durationMin > 240) {
        throw new AppError(
          `Session duration (${durationMin} min) on ${day} is outside safe bounds (15–240 min).`,
          502,
          'PLANNER_INVALID_DURATION',
        );
      }

      const fitsSlot = dayWindows.some((w) => startMin >= w.start && endMin <= w.end);
      if (!fitsSlot) {
        throw new AppError(
          `Generated session ${startTime}–${endTime} on ${day} falls outside your available study slots.`,
          502,
          'PLANNER_OUTSIDE_SLOT',
        );
      }

      const subject = sanitizePlainText(s.subject, 80);
      const topic = sanitizePlainText(s.topic, 140) || 'Core concepts & practice';
      const activity = sanitizePlainText(s.activity, 80) || 'Focused study';
      const revisionTask = sanitizePlainText(s.revisionTask, 120) || undefined;
      if (!subject) {
        throw new AppError(`Session on ${day} is missing a subject name.`, 502, 'PLANNER_MISSING_SUBJECT');
      }

      const rawBreak = Number(s.breakAfterMinutes);
      const breakAfterMinutes =
        Number.isFinite(rawBreak) && rawBreak >= 0 && rawBreak <= 60
          ? Math.round(rawBreak)
          : inputs.breakDurationMinutes;

      targetList.push({
        id:
          typeof s.id === 'string' && /^[a-zA-Z0-9_-]{4,32}$/.test(s.id)
            ? s.id
            : generateSessionId(),
        startTime,
        endTime,
        subject,
        topic,
        activity,
        revisionTask,
        breakAfterMinutes,
      });
      totalSessions += 1;
    }
  }

  if (totalSessions === 0) {
    throw new AppError(
      'Generated schedule contained no study sessions.',
      502,
      'PLANNER_EMPTY_SCHEDULE',
    );
  }

  // Sort sessions chronologically and strictly verify zero overlaps per day
  const days: StudyDaySchedule[] = VALID_WEEKDAYS.map((day) => {
    const list = (sessionsByDay.get(day) ?? []).sort(
      (a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime),
    );
    for (let i = 1; i < list.length; i += 1) {
      const prev = list[i - 1];
      const curr = list[i];
      if (parseTimeToMinutes(curr.startTime) < parseTimeToMinutes(prev.endTime)) {
        throw new AppError(
          `Overlapping study sessions detected on ${day} (${prev.startTime}–${prev.endTime} and ${curr.startTime}–${curr.endTime}).`,
          502,
          'PLANNER_OVERLAPPING_SESSIONS',
        );
      }
    }
    return { day, sessions: list };
  });

  return {
    planTitle,
    weekStarting: inputs.weekStarting,
    timezone: inputs.timezone,
    assumptions,
    days,
  };
}

export function validateEditableSchedule(rawSchedule: unknown): StudyPlanSchedule {
  if (!rawSchedule || typeof rawSchedule !== 'object' || Array.isArray(rawSchedule)) {
    throw new AppError('Schedule must be a valid JSON object.', 400, 'INVALID_SCHEDULE');
  }

  const obj = rawSchedule as Record<string, unknown>;
  const planTitle = sanitizePlainText(obj.planTitle, 100);
  if (!planTitle) {
    throw new AppError('Plan title is required.', 400, 'INVALID_PLAN_TITLE');
  }

  const weekStarting = typeof obj.weekStarting === 'string' ? obj.weekStarting.trim() : '';
  if (!isValidIsoDate(weekStarting)) {
    throw new AppError('Week starting date must be a valid YYYY-MM-DD date.', 400, 'INVALID_WEEK_STARTING_DATE');
  }

  const timezone = typeof obj.timezone === 'string' ? obj.timezone.trim() : '';
  if (!isValidTimeZone(timezone)) {
    throw new AppError('Timezone must be a valid IANA timezone identifier.', 400, 'INVALID_TIMEZONE');
  }

  const assumptions = Array.isArray(obj.assumptions)
    ? obj.assumptions.map((a) => sanitizePlainText(a, 220)).filter(Boolean).slice(0, 10)
    : [];

  if (!Array.isArray(obj.days)) {
    throw new AppError('Schedule days must be an array.', 400, 'INVALID_SCHEDULE_DAYS');
  }

  const sessionsByDay = new Map<PlannerWeekday, StudySessionItem[]>();
  for (const day of VALID_WEEKDAYS) {
    sessionsByDay.set(day, []);
  }

  let totalSessions = 0;

  for (const rawDay of obj.days) {
    if (!rawDay || typeof rawDay !== 'object') {
      throw new AppError('Each day entry must be an object.', 400, 'INVALID_DAY');
    }
    const dayObj = rawDay as Record<string, unknown>;
    const day = normalizeWeekday(dayObj.day);
    if (!day) {
      throw new AppError(`Invalid weekday "${String(dayObj.day)}".`, 400, 'INVALID_WEEKDAY');
    }
    if (!Array.isArray(dayObj.sessions)) {
      throw new AppError(`Sessions for ${day} must be an array.`, 400, 'INVALID_SESSIONS');
    }

    const list = sessionsByDay.get(day) ?? [];
    for (const rawSess of dayObj.sessions) {
      if (!rawSess || typeof rawSess !== 'object') {
        throw new AppError(`Invalid session entry on ${day}.`, 400, 'INVALID_SESSION');
      }
      const s = rawSess as Record<string, unknown>;
      const startTime = normalizeTimeString(s.startTime);
      const endTime = normalizeTimeString(s.endTime);
      if (!startTime || !endTime) {
        throw new AppError(`Sessions on ${day} must use valid HH:MM times.`, 400, 'INVALID_TIME');
      }
      if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
        throw new AppError(
          `Session on ${day} (${startTime}–${endTime}) must end after it starts.`,
          400,
          'INVALID_TIME_ORDER',
        );
      }
      const subject = sanitizePlainText(s.subject, 80);
      const topic = sanitizePlainText(s.topic, 140);
      const activity = sanitizePlainText(s.activity, 80);
      if (!subject || !topic || !activity) {
        throw new AppError(
          `Every session on ${day} requires a subject, topic, and activity.`,
          400,
          'MISSING_SESSION_FIELDS',
        );
      }

      const rawBreak = Number(s.breakAfterMinutes ?? 0);
      if (!Number.isFinite(rawBreak) || rawBreak < 0 || rawBreak > 120) {
        throw new AppError(`Break duration on ${day} must be between 0 and 120 minutes.`, 400, 'INVALID_BREAK');
      }

      list.push({
        id:
          typeof s.id === 'string' && /^[a-zA-Z0-9_-]{4,32}$/.test(s.id)
            ? s.id
            : generateSessionId(),
        startTime,
        endTime,
        subject,
        topic,
        activity,
        breakAfterMinutes: Math.round(rawBreak),
      });
      totalSessions += 1;
    }
  }

  if (totalSessions === 0) {
    throw new AppError('Schedule must include at least one study session before saving.', 400, 'EMPTY_SCHEDULE');
  }

  const days: StudyDaySchedule[] = VALID_WEEKDAYS.map((day) => {
    const sorted = (sessionsByDay.get(day) ?? []).sort(
      (a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime),
    );
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (parseTimeToMinutes(curr.startTime) < parseTimeToMinutes(prev.endTime)) {
        throw new AppError(
          `Overlapping study sessions on ${day}: ${prev.startTime}–${prev.endTime} overlaps with ${curr.startTime}–${curr.endTime}.`,
          400,
          'OVERLAPPING_SESSIONS',
        );
      }
    }
    return { day, sessions: sorted };
  });

  return {
    planTitle,
    weekStarting,
    timezone,
    assumptions,
    days,
  };
}
