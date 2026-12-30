import type { PlannerWeekday, StudySessionItem } from '../../types/planner';

export const WEEKDAYS: readonly PlannerWeekday[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const COMMON_TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+5:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+8:00)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+4:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AET)' },
] as const;

export interface SubjectAccentStyle {
  swatch: string;
  surface: string;
}

const SUBJECT_ACCENTS: readonly SubjectAccentStyle[] = [
  {
    swatch: 'bg-blue-600 dark:bg-blue-500',
    surface: 'border-blue-200 bg-blue-50/40 dark:border-blue-900/70 dark:bg-blue-950/20',
  },
  {
    swatch: 'bg-emerald-600 dark:bg-emerald-500',
    surface: 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/70 dark:bg-emerald-950/20',
  },
  {
    swatch: 'bg-amber-600 dark:bg-amber-500',
    surface: 'border-amber-200 bg-amber-50/40 dark:border-amber-900/70 dark:bg-amber-950/20',
  },
  {
    swatch: 'bg-indigo-600 dark:bg-indigo-500',
    surface: 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/70 dark:bg-indigo-950/20',
  },
  {
    swatch: 'bg-rose-600 dark:bg-rose-500',
    surface: 'border-rose-200 bg-rose-50/40 dark:border-rose-900/70 dark:bg-rose-950/20',
  },
  {
    swatch: 'bg-teal-600 dark:bg-teal-500',
    surface: 'border-teal-200 bg-teal-50/40 dark:border-teal-900/70 dark:bg-teal-950/20',
  },
];

export function getSubjectAccent(subject: string): SubjectAccentStyle {
  const normalized = subject.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_ACCENTS[hash % SUBJECT_ACCENTS.length];
}

export function parseTimeMinutes(hhmm: string): number {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return -1;
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return -1;
  }
  return h * 60 + m;
}

export function findOverlappingSession(
  daySessions: StudySessionItem[],
  candidateStart: string,
  candidateEnd: string,
  ignoreSessionId?: string,
): StudySessionItem | null {
  const cStart = parseTimeMinutes(candidateStart);
  const cEnd = parseTimeMinutes(candidateEnd);
  if (cStart < 0 || cEnd <= cStart) {
    return null;
  }
  for (const s of daySessions) {
    if (ignoreSessionId && s.id === ignoreSessionId) {
      continue;
    }
    const sStart = parseTimeMinutes(s.startTime);
    const sEnd = parseTimeMinutes(s.endTime);
    if (cStart < sEnd && cEnd > sStart) {
      return s;
    }
  }
  return null;
}

export function getNextMondayIso(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const daysUntilMonday = day === 0 ? 1 : day === 1 ? 0 : 8 - day;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMonday);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayCalendarLabel(weekStarting: string, weekdayIndex: number): string {
  const match = weekStarting.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return '';
  }
  const base = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(base.getTime())) {
    return '';
  }
  base.setUTCDate(base.getUTCDate() + weekdayIndex);
  return base.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
