import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock, MapPin, MessageSquare, RotateCw, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { COMMON_TIMEZONES } from '../components/planner/SubjectColorUtils';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionCard } from '../components/ui/SectionCard';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';
import { ApiClientError, fetchPublicEvents } from '../services/apiClient';
import type { PublicCampusEvent } from '../types/events';

const EVENT_CATEGORIES = ['All', 'Academic', 'Technical', 'Cultural', 'Sports'] as const;
type EventCategoryFilter = (typeof EVENT_CATEGORIES)[number];

const TIMELINES = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'all', label: 'All Dates' },
] as const;
type EventTimelineFilter = (typeof TIMELINES)[number]['id'];

export function EventsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<EventCategoryFilter>('All');
  const [timeline, setTimeline] = useState<EventTimelineFilter>('upcoming');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  const [events, setEvents] = useState<PublicCampusEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<PublicCampusEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublicEvents({
        query: searchQuery,
        category,
        timeline,
        tz: timezone,
        limit: 20,
      });
      setEvents(data.events);
      setSelectedEvent((prev) =>
        prev ? data.events.find((e) => e.id === prev.id) ?? null : null,
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load campus events.',
      );
    } finally {
      setLoading(false);
    }
  }, [searchQuery, category, timeline, timezone]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadEvents();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadEvents]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Events & Announcements"
        description="Browse upcoming workshops, seminars, hackathons, and campus activities from the verified events database."
        action={
          <Link to="/chat" className="cg-btn-secondary">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ask Events in Chat</span>
          </Link>
        }
      />

      <SectionCard>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative max-w-md flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#64748B]"
                aria-hidden="true"
              />
              <label htmlFor="events-search" className="sr-only">
                Search campus events
              </label>
              <input
                id="events-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search event titles, descriptions, or venues..."
                className="cg-input min-h-[40px] pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="events-timezone" className="sr-only">
                Display timezone
              </label>
              <select
                id="events-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="cg-input min-h-[40px] w-auto px-3 text-xs font-medium"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.value}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void loadEvents()}
                disabled={loading}
                aria-label="Refresh events"
                className="cg-btn-secondary"
              >
                <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.08] dark:bg-[#10172A]"
              role="group"
              aria-label="Event category filter"
            >
              {EVENT_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  aria-pressed={category === item}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                    category === item
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div
              className="inline-flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.08] dark:bg-[#10172A]"
              role="group"
              aria-label="Event timeline filter"
            >
              {TIMELINES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTimeline(item.id)}
                  aria-pressed={timeline === item.id}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                    timeline === item.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </SectionCard>

      {error ? (
        <ErrorState
          title="Unable to load events"
          message={error}
          onRetry={() => void loadEvents()}
        />
      ) : loading ? (
        <LoadingState label="Loading campus events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
          title={
            searchQuery.trim()
              ? `No events match "${searchQuery.trim()}"`
              : `No ${timeline === 'all' ? '' : `${timeline} `}events in ${category}`
          }
          description="Only active, public campus events added by an authorized administrator appear here. Check back later or ask in Chat."
          action={
            <Link to="/admin" className="cg-btn-secondary">
              Manage Events in Admin
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className={`grid gap-4 ${selectedEvent ? 'sm:grid-cols-2 lg:col-span-7' : 'sm:grid-cols-2 lg:col-span-12 lg:grid-cols-3'}`}>
            {events.map((evt) => {
              const isSelected = selectedEvent?.id === evt.id;
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => setSelectedEvent(isSelected ? null : evt)}
                  className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                    isSelected
                      ? 'border-violet-500 bg-violet-50/40 dark:border-[#8B5CF6] dark:bg-[#1B2640]'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#151E33] dark:hover:border-white/[0.16] dark:hover:bg-[#1B2640]/80'
                  }`}
                >
                  <div>
                    <p className="text-xs font-medium text-blue-700 dark:text-[#60A5FA]">
                      <span>{evt.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="text-slate-500 dark:text-[#A1AABD]">{evt.timezone}</span>
                    </p>
                    <h2 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                      {evt.title}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-[#A1AABD]">
                      {evt.description}
                    </p>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-white/[0.07] dark:text-[#CBD5E1]">
                    <p className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-[#A1AABD]" aria-hidden="true" />
                      <span>{evt.startAtFormatted}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-[#A1AABD]" aria-hidden="true" />
                      <span className="truncate">{evt.venue}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedEvent ? (
            <SectionCard className="lg:col-span-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-white/[0.08]">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-blue-700 dark:text-[#60A5FA]">
                    {selectedEvent.category} · Event Details
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {selectedEvent.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  aria-label="Close event details"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <dl className="mt-4 space-y-3 text-xs">
                <div>
                  <dt className="font-medium text-slate-500 dark:text-[#A1AABD]">
                    Start ({selectedEvent.timezone})
                  </dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC]">
                    {selectedEvent.startAtFormatted}
                  </dd>
                </div>

                {selectedEvent.endAtFormatted ? (
                  <div>
                    <dt className="font-medium text-slate-500 dark:text-[#A1AABD]">
                      End ({selectedEvent.timezone})
                    </dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC]">
                      {selectedEvent.endAtFormatted}
                    </dd>
                  </div>
                ) : null}

                <div>
                  <dt className="font-medium text-slate-500 dark:text-[#A1AABD]">Venue</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-[#F8FAFC]">{selectedEvent.venue}</dd>
                </div>

                <div>
                  <dt className="font-medium text-slate-500 dark:text-[#A1AABD]">Description</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-[#CBD5E1]">
                    {selectedEvent.description}
                  </dd>
                </div>

                <div className="border-t border-slate-100 pt-2.5 dark:border-white/[0.07]">
                  <dt className="font-medium text-slate-500 dark:text-[#A1AABD]">Stored UTC Timestamp</dt>
                  <dd className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#A1AABD]">
                    {selectedEvent.startAtUtc}
                  </dd>
                </div>
              </dl>
            </SectionCard>
          ) : null}
        </div>
      )}
    </div>
  );
}
