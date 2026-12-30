import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Pencil, Plus, RotateCw, Trash2, X } from 'lucide-react';
import {
  ApiClientError,
  createAdminEvent,
  deleteAdminEvent,
  fetchAdminEvents,
  updateAdminEvent,
} from '../../services/apiClient';
import type {
  AdminCampusEvent,
  EventCategory,
  EventStatus,
} from '../../types/events';
import { SectionCard } from '../ui/SectionCard';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateViews';

const CATEGORIES: EventCategory[] = ['Academic', 'Technical', 'Cultural', 'Sports'];
const STATUSES: EventStatus[] = ['active', 'cancelled', 'archived'];

function toIstLocalInput(utcIso?: string): string {
  if (!utcIso) {
    return '';
  }
  const ms = Date.parse(utcIso);
  if (Number.isNaN(ms)) {
    return '';
  }
  // Format UTC instant in Asia/Kolkata (+05:30) as YYYY-MM-DDTHH:mm
  const istMs = ms + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 16);
}

function toIstIsoWithOffset(localDatetime: string): string {
  const clean = localDatetime.trim();
  if (!clean) {
    return '';
  }
  return `${clean}:00+05:30`;
}

export function AdminEventsManager() {
  const [events, setEvents] = useState<AdminCampusEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('Technical');
  const [venue, setVenue] = useState('');
  const [startAtLocal, setStartAtLocal] = useState('');
  const [endAtLocal, setEndAtLocal] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<EventStatus>('active');
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminEvents('Asia/Kolkata');
      setEvents(res.events);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load managed campus events.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Technical');
    setVenue('');
    setStartAtLocal('');
    setEndAtLocal('');
    setDescription('');
    setStatus('active');
    setIsPublic(true);
    setFormError(null);
  };

  const startEdit = (evt: AdminCampusEvent) => {
    setFormError(null);
    setFormSuccess(null);
    setEditingId(evt.id);
    setTitle(evt.title);
    setCategory(evt.category);
    setVenue(evt.venue);
    setStartAtLocal(toIstLocalInput(evt.startAtUtc));
    setEndAtLocal(toIstLocalInput(evt.endAtUtc));
    setDescription(evt.description);
    setStatus(evt.status);
    setIsPublic(evt.isPublic);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!startAtLocal) {
      setFormError('Start date and time are required.');
      return;
    }
    if (endAtLocal && endAtLocal <= startAtLocal) {
      setFormError('End date/time must be after start date/time.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        venue: venue.trim(),
        startAt: toIstIsoWithOffset(startAtLocal),
        endAt: endAtLocal ? toIstIsoWithOffset(endAtLocal) : null,
        status,
        isPublic,
      };

      if (editingId) {
        const res = await updateAdminEvent(editingId, payload);
        setFormSuccess(`Updated "${res.event.title}".`);
      } else {
        const res = await createAdminEvent({
          ...payload,
          endAt: payload.endAt ?? undefined,
        });
        setFormSuccess(`Published "${res.event.title}".`);
      }

      resetForm();
      await loadEvents();
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to save campus event.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (evt: AdminCampusEvent) => {
    setBusyId(evt.id);
    setError(null);
    try {
      const nextStatus: EventStatus = evt.status === 'active' ? 'archived' : 'active';
      const res = await updateAdminEvent(evt.id, { status: nextStatus });
      setEvents((prev) => prev.map((e) => (e.id === evt.id ? res.event : e)));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update event status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (evt: AdminCampusEvent) => {
    setBusyId(evt.id);
    setError(null);
    try {
      await deleteAdminEvent(evt.id);
      setEvents((prev) => prev.filter((e) => e.id !== evt.id));
      if (editingId === evt.id) {
        resetForm();
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to delete event.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
              {editingId ? 'Edit Campus Event' : 'Create Campus Event'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A1AABD]">
              Enter date/time in Asia/Kolkata (IST); dates are converted and stored in UTC on the server.
            </p>
          </div>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel Edit</span>
            </button>
          ) : null}
        </div>

        {formError ? (
          <div className="mt-4">
            <ErrorState title="Event validation error" message={formError} />
          </div>
        ) : null}

        {formSuccess ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
          >
            {formSuccess}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="admin-event-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Event Title
            </label>
            <input
              id="admin-event-title"
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., AI & Cloud Architecture Workshop"
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-category"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Category
            </label>
            <select
              id="admin-event-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-event-venue"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Venue
            </label>
            <input
              id="admin-event-venue"
              type="text"
              required
              minLength={2}
              maxLength={140}
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="e.g., Main Auditorium, Block B"
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-start"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Start Date & Time (IST)
            </label>
            <input
              id="admin-event-start"
              type="datetime-local"
              required
              value={startAtLocal}
              onChange={(e) => setStartAtLocal(e.target.value)}
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-end"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              End Date & Time (IST, optional)
            </label>
            <input
              id="admin-event-end"
              type="datetime-local"
              value={endAtLocal}
              onChange={(e) => setEndAtLocal(e.target.value)}
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-status"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Status
            </label>
            <select
              id="admin-event-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as EventStatus)}
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Visible to students & chat lookup (public)</span>
            </label>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="admin-event-description"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Description
            </label>
            <textarea
              id="admin-event-description"
              rows={3}
              required
              minLength={5}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize agenda, speakers, registration notes, or eligibility..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC]"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center gap-2 cg-primary-gradient rounded-xl px-5 py-2 text-sm font-semibold text-white transition-colors  disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] "
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Campus Event'
                    : 'Publish Campus Event'}
              </span>
            </button>
          </div>
        </form>
      </SectionCard>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Managed Campus Events ({events.length})
          </h2>
          <button
            type="button"
            onClick={() => void loadEvents()}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#1B2640] dark:text-slate-200"
          >
            <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {error ? (
          <ErrorState
            title="Event management error"
            message={error}
            onRetry={() => void loadEvents()}
          />
        ) : null}

        {loading ? (
          <LoadingState label="Loading managed events..." />
        ) : events.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
            title="No campus events created yet"
            description="Create a campus event above to populate the Events directory and enable AI event lookup."
          />
        ) : (
          <SectionCard className="overflow-hidden p-0 sm:p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#A1AABD]">
                  <tr>
                    <th className="px-4 py-3">Event & Venue</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3">Start (IST)</th>
                    <th className="px-3 py-3">Visibility</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.07]">
                  {events.map((evt) => {
                    const isBusy = busyId === evt.id;
                    return (
                      <tr key={evt.id} className="hover:bg-slate-50/70 dark:hover:bg-[#1B2640]/50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-[#F8FAFC]">
                            {evt.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#A1AABD]">
                            {evt.venue}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">
                          {evt.category}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {evt.startAtFormatted}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {evt.isPublic ? 'Public' : 'Private'}
                        </td>
                        <td className="px-3 py-3 text-xs font-medium">
                          <span
                            className={
                              evt.status === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : evt.status === 'cancelled'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-[#A1AABD]'
                            }
                          >
                            {evt.status.charAt(0).toUpperCase() + evt.status.slice(1)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => startEdit(evt)}
                              aria-label={`Edit ${evt.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#1B2640] dark:hover:text-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleArchive(evt)}
                              className="inline-flex min-h-[32px] items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#1B2640] dark:text-slate-200"
                            >
                              {evt.status === 'active' ? 'Archive' : 'Activate'}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(evt)}
                              aria-label={`Delete ${evt.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
