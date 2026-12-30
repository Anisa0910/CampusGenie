import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PlannerWeekday,
  StudyPlanSchedule,
  StudySessionItem,
} from '../../types/planner';
import { SectionCard } from '../ui/SectionCard';
import {
  WEEKDAYS,
  findOverlappingSession,
  getDayCalendarLabel,
  getSubjectAccent,
  parseTimeMinutes,
} from './SubjectColorUtils';

interface StudyTimetableProps {
  schedule: StudyPlanSchedule;
  disclaimer: string;
  activeSavedPlanId: string | null;
  hasUnsavedChanges: boolean;
  isRegenerating: boolean;
  isSaving: boolean;
  onUpdateSchedule: (next: StudyPlanSchedule) => void;
  onRegenerate: () => void;
  onSavePlan: () => void;
}

interface SessionDraftState {
  day: PlannerWeekday;
  sessionId: string | null; // null when adding a new session
  startTime: string;
  endTime: string;
  subject: string;
  topic: string;
  activity: string;
  breakAfterMinutes: string;
}

export function StudyTimetable({
  schedule,
  disclaimer,
  activeSavedPlanId,
  hasUnsavedChanges,
  isRegenerating,
  isSaving,
  onUpdateSchedule,
  onRegenerate,
  onSavePlan,
}: StudyTimetableProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(schedule.planTitle);
  const [sessionDraft, setSessionDraft] = useState<SessionDraftState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [showEmptyDaysOnMobile, setShowEmptyDaysOnMobile] = useState(false);

  const totalSessions = schedule.days.reduce((sum, d) => sum + d.sessions.length, 0);
  const totalMinutes = schedule.days.reduce(
    (sum, d) =>
      sum +
      d.sessions.reduce((dayAcc, s) => {
        const diff = parseTimeMinutes(s.endTime) - parseTimeMinutes(s.startTime);
        return dayAcc + (diff > 0 ? diff : 0);
      }, 0),
    0,
  );

  const handleTitleSave = (event: FormEvent) => {
    event.preventDefault();
    const clean = titleDraft.trim();
    if (!clean) {
      return;
    }
    onUpdateSchedule({ ...schedule, planTitle: clean });
    setEditingTitle(false);
  };

  const openEditSession = (day: PlannerWeekday, session: StudySessionItem) => {
    setEditError(null);
    setSessionDraft({
      day,
      sessionId: session.id,
      startTime: session.startTime,
      endTime: session.endTime,
      subject: session.subject,
      topic: session.topic,
      activity: session.activity,
      breakAfterMinutes: String(session.breakAfterMinutes),
    });
  };

  const openAddSession = (day: PlannerWeekday) => {
    setEditError(null);
    const existing = schedule.days.find((d) => d.day === day)?.sessions ?? [];
    const last = existing[existing.length - 1];
    let defaultStart = '18:00';
    let defaultEnd = '18:45';
    if (last) {
      const lastEnd = parseTimeMinutes(last.endTime);
      const nextStart = Math.min(lastEnd + (last.breakAfterMinutes || 10), 22 * 60);
      const nextEnd = Math.min(nextStart + 45, 23 * 60 + 45);
      if (nextEnd > nextStart) {
        defaultStart = `${String(Math.floor(nextStart / 60)).padStart(2, '0')}:${String(nextStart % 60).padStart(2, '0')}`;
        defaultEnd = `${String(Math.floor(nextEnd / 60)).padStart(2, '0')}:${String(nextEnd % 60).padStart(2, '0')}`;
      }
    }
    setSessionDraft({
      day,
      sessionId: null,
      startTime: defaultStart,
      endTime: defaultEnd,
      subject: '',
      topic: '',
      activity: 'Revision',
      breakAfterMinutes: '10',
    });
  };

  const handleSaveSessionDraft = (event: FormEvent) => {
    event.preventDefault();
    if (!sessionDraft) {
      return;
    }

    const startMin = parseTimeMinutes(sessionDraft.startTime);
    const endMin = parseTimeMinutes(sessionDraft.endTime);
    if (startMin < 0 || endMin < 0 || endMin <= startMin) {
      setEditError('End time must be after start time (HH:MM).');
      return;
    }

    const subject = sessionDraft.subject.trim();
    const topic = sessionDraft.topic.trim();
    const activity = sessionDraft.activity.trim();
    if (!subject || !topic || !activity) {
      setEditError('Subject, topic, and activity are required.');
      return;
    }

    const breakVal = Number(sessionDraft.breakAfterMinutes);
    if (!Number.isInteger(breakVal) || breakVal < 0 || breakVal > 120) {
      setEditError('Break duration must be between 0 and 120 minutes.');
      return;
    }

    const targetDay = schedule.days.find((d) => d.day === sessionDraft.day);
    const existingSessions = targetDay?.sessions ?? [];
    const overlap = findOverlappingSession(
      existingSessions,
      sessionDraft.startTime,
      sessionDraft.endTime,
      sessionDraft.sessionId ?? undefined,
    );
    if (overlap) {
      setEditError(
        `Conflicts with ${overlap.subject} (${overlap.startTime}–${overlap.endTime}) on ${sessionDraft.day}.`,
      );
      return;
    }

    const nextItem: StudySessionItem = {
      id: sessionDraft.sessionId ?? `ses_${Date.now().toString(36)}`,
      startTime: sessionDraft.startTime,
      endTime: sessionDraft.endTime,
      subject,
      topic,
      activity,
      breakAfterMinutes: breakVal,
    };

    const nextDays = schedule.days.map((d) => {
      if (d.day !== sessionDraft.day) {
        return d;
      }
      const filtered = sessionDraft.sessionId
        ? d.sessions.filter((s) => s.id !== sessionDraft.sessionId)
        : d.sessions;
      const updated = [...filtered, nextItem].sort(
        (a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime),
      );
      return { ...d, sessions: updated };
    });

    onUpdateSchedule({ ...schedule, days: nextDays });
    setSessionDraft(null);
    setEditError(null);
  };

  const handleDeleteSession = (day: PlannerWeekday, sessionId: string) => {
    if (totalSessions <= 1) {
      setEditError('A weekly timetable must keep at least one study session.');
      return;
    }
    setEditError(null);
    const nextDays = schedule.days.map((d) =>
      d.day === day
        ? { ...d, sessions: d.sessions.filter((s) => s.id !== sessionId) }
        : d,
    );
    onUpdateSchedule({ ...schedule, days: nextDays });
    if (sessionDraft?.sessionId === sessionId) {
      setSessionDraft(null);
    }
  };

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        <span>{disclaimer}</span>
      </div>

      <SectionCard>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-white/[0.08]">
          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <form onSubmit={handleTitleSave} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  maxLength={100}
                  aria-label="Study plan title"
                  autoFocus
                  className="min-h-[38px] w-full max-w-sm rounded-lg border border-[#8B5CF6] bg-white px-3 text-sm font-medium text-slate-900 focus:outline-none dark:bg-[#10172A] dark:text-[#F8FAFC]"
                />
                <button
                  type="submit"
                  aria-label="Save plan title"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg cg-primary-gradient text-white"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(schedule.planTitle);
                    setEditingTitle(false);
                  }}
                  aria-label="Cancel title edit"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-[#1B2640]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {schedule.planTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(schedule.planTitle);
                    setEditingTitle(true);
                  }}
                  aria-label="Edit study plan title"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#1B2640] dark:hover:text-slate-100"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-[#A1AABD]">
              <span className="font-mono tabular-nums">Week of {schedule.weekStarting}</span>
              <span aria-hidden="true">·</span>
              <span>{schedule.timezone}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{totalSessions} sessions</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {(totalMinutes / 60).toFixed(1)}h planned
              </span>
              {activeSavedPlanId ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {hasUnsavedChanges ? 'Unsaved edits' : 'Saved to your account'}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isRegenerating || isSaving}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:border-white/[0.1] dark:bg-[#151E33] dark:text-slate-200 dark:hover:bg-[#1B2640]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRegenerating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRegenerating ? 'Regenerating...' : 'Regenerate'}</span>
            </button>

            <button
              type="button"
              onClick={onSavePlan}
              disabled={isSaving || isRegenerating}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap cg-primary-gradient rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors  disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              {activeSavedPlanId && !hasUnsavedChanges ? (
                <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isSaving
                  ? 'Saving...'
                  : activeSavedPlanId
                    ? 'Update Saved Plan'
                    : 'Save Plan'}
              </span>
            </button>
          </div>
        </div>

        {schedule.assumptions.length > 0 ? (
          <div className="mt-4 border-b border-slate-200 pb-4 dark:border-white/[0.08]">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Scheduling notes
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600 dark:text-[#A1AABD]">
              {schedule.assumptions.map((note, idx) => (
                <li key={`${idx}-${note.slice(0, 16)}`}>{note}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {editError ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
          >
            {editError}
          </div>
        ) : null}

        {sessionDraft ? (
          <form
            onSubmit={handleSaveSessionDraft}
            className="mt-4 rounded-xl border border-blue-200 bg-slate-50 p-4 dark:border-[#8B5CF6]/35 dark:bg-[#10172A]"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                {sessionDraft.sessionId
                  ? `Edit ${sessionDraft.day} session`
                  : `Add session on ${sessionDraft.day}`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSessionDraft(null);
                  setEditError(null);
                }}
                aria-label="Close session editor"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 dark:hover:bg-[#1B2640]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Start time
                </label>
                <input
                  type="time"
                  required
                  value={sessionDraft.startTime}
                  onChange={(e) =>
                    setSessionDraft((prev) => (prev ? { ...prev, startTime: e.target.value } : null))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  End time
                </label>
                <input
                  type="time"
                  required
                  value={sessionDraft.endTime}
                  onChange={(e) =>
                    setSessionDraft((prev) => (prev ? { ...prev, endTime: e.target.value } : null))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Break after (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={sessionDraft.breakAfterMinutes}
                  onChange={(e) =>
                    setSessionDraft((prev) =>
                      prev ? { ...prev, breakAfterMinutes: e.target.value } : null,
                    )
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={sessionDraft.subject}
                  onChange={(e) =>
                    setSessionDraft((prev) => (prev ? { ...prev, subject: e.target.value } : null))
                  }
                  placeholder="e.g., DBMS"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Topic
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={sessionDraft.topic}
                  onChange={(e) =>
                    setSessionDraft((prev) => (prev ? { ...prev, topic: e.target.value } : null))
                  }
                  placeholder="e.g., Normalization & B-Trees"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Activity
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={sessionDraft.activity}
                  onChange={(e) =>
                    setSessionDraft((prev) => (prev ? { ...prev, activity: e.target.value } : null))
                  }
                  placeholder="e.g., Problem Practice"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSessionDraft(null);
                  setEditError(null);
                }}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#151E33] dark:text-slate-200 dark:hover:bg-[#1B2640]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center cg-primary-gradient rounded-xl px-4 py-2 text-xs font-semibold text-white "
              >
                {sessionDraft.sessionId ? 'Apply Changes' : 'Add Session'}
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-4 flex items-center justify-between md:hidden">
          <span className="text-xs text-slate-500 dark:text-[#A1AABD]">
            Showing {showEmptyDaysOnMobile ? 'all 7 days' : 'days with sessions'}
          </span>
          <button
            type="button"
            onClick={() => setShowEmptyDaysOnMobile((prev) => !prev)}
            className="text-xs font-medium text-blue-700 underline-offset-4 hover:underline dark:text-[#60A5FA]"
          >
            {showEmptyDaysOnMobile ? 'Hide empty days' : 'Show all 7 days'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {WEEKDAYS.map((day, idx) => {
            const dayRecord = schedule.days.find((d) => d.day === day);
            const sessions = dayRecord?.sessions ?? [];
            const calendarDate = getDayCalendarLabel(schedule.weekStarting, idx);
            const hiddenOnMobile = sessions.length === 0 && !showEmptyDaysOnMobile;

            return (
              <div
                key={day}
                className={`${hiddenOnMobile ? 'hidden md:flex' : 'flex'} min-w-0 flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/[0.08] dark:bg-[#10172A]`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-white/[0.08]">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                      {day}
                    </h3>
                    {calendarDate ? (
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#A1AABD]">
                        {calendarDate}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddSession(day)}
                    aria-label={`Add session to ${day}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {sessions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400 dark:text-[#F8FAFC]0">
                    Rest / Open
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    {sessions.map((session) => {
                      const accent = getSubjectAccent(session.subject);
                      return (
                        <div
                          key={session.id}
                          className={`rounded-lg border p-2.5 ${accent.surface}`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <p className="font-mono text-[11px] font-medium tabular-nums text-slate-700 dark:text-slate-300">
                              {session.startTime}–{session.endTime}
                            </p>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openEditSession(day, session)}
                                aria-label={`Edit ${session.subject} session on ${day}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-white/80 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-slate-100"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSession(day, session.id)}
                                aria-label={`Remove ${session.subject} session on ${day}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-[#A1AABD] dark:hover:bg-red-950/50 dark:hover:text-red-300"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1 flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-sm ${accent.swatch}`}
                              aria-hidden="true"
                            />
                            <p className="truncate font-display text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                              {session.subject}
                            </p>
                          </div>

                          <p className="mt-1 text-xs leading-snug text-slate-700 dark:text-slate-300">
                            {session.topic}
                          </p>

                          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-[#A1AABD]">
                            {session.activity}
                            {session.breakAfterMinutes > 0 ? (
                              <>
                                {' · '}
                                <span className="font-mono tabular-nums">
                                  {session.breakAfterMinutes}m break
                                </span>
                              </>
                            ) : null}
                          </p>

                          {session.revisionTask ? (
                            <div className="mt-2 rounded-md bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-700 dark:bg-violet-500/15 dark:text-[#C4B5FD] border border-violet-500/20">
                              <span className="font-semibold">Revision Task:</span> {session.revisionTask}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
