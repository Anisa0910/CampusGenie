import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, LogOut, RotateCw, ShieldCheck } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionCard } from '../components/ui/SectionCard';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { usePreferences } from '../context/PreferencesContext';
import { useSession } from '../context/SessionContext';
import { ApiClientError, fetchSystemHealth } from '../services/apiClient';
import type { SystemHealthResponse, ThemeMode } from '../types/navigation';

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function formatDatabaseStatus(status: SystemHealthResponse['database']['status']): string {
  switch (status) {
    case 'connected':
      return 'Connected';
    case 'not_configured':
      return 'Not configured';
    case 'unavailable':
      return 'Unavailable';
  }
}

function getInitials(fullName: string): string {
  return (
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'S'
  );
}

export function SettingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useSession();
  const { theme, setTheme } = usePreferences();
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleBack = () => {
    if (location.key !== 'default' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/chat');
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      navigate('/login', { replace: true });
    }
  };

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSystemHealth();
      setHealth(data);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to retrieve backend health status.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          title="Back"
          className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:border-white/[0.1] dark:bg-[#151E33] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6]/55 dark:hover:bg-[#1B2640]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Settings"
            description="Manage your profile summary, display preferences, account session, and backend status."
            action={
              <button
                type="button"
                onClick={() => void loadHealth()}
                disabled={loading}
                className="cg-btn-secondary"
              >
                <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh Status</span>
              </button>
            }
          />
        </div>
      </div>

      {user ? (
        <SectionCard>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div
                aria-hidden="true"
                className="cg-primary-gradient flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
              >
                {getInitials(user.fullName)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    {user.fullName}
                  </h2>
                  {user.isDemoAccount ? (
                    <span className="text-[11px] font-semibold tracking-wider text-violet-700 dark:text-[#A78BFA]">
                      DEMO ACCOUNT
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-sm text-slate-600 dark:text-[#A1AABD]">
                  {user.email}
                </p>
                <p className="mt-0.5 text-xs font-medium text-blue-700 dark:text-[#60A5FA]">
                  {user.course} · Semester {user.semester}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link to="/admin" className="cg-btn-secondary">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin Portal</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:border-red-500/30 dark:bg-red-950/25 dark:text-red-300 dark:hover:bg-red-950/45"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{loggingOut ? 'Logging out...' : 'Log out'}</span>
              </button>
            </div>
          </div>
        </SectionCard>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Appearance
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1AABD]">
            Choose light or dark contrast for your CampusGenie workspace.
          </p>
          <div
            className="mt-4 inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.08] dark:bg-[#10172A]"
            role="group"
            aria-label="Theme selection"
          >
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setTheme(option.value)}
                aria-pressed={theme === option.value}
                className={`min-h-[36px] whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                  theme === option.value
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-gradient-to-br dark:from-[#8B5CF6] dark:to-[#3B82F6] dark:text-[#F8FAFC]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Language &amp; Privacy
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
            Automatic language detection is always active — CampusGenie replies in the same language as your latest message (English, Hindi, Kannada, Urdu, Hinglish, and more). API keys and database credentials remain strictly on the server.
          </p>
        </SectionCard>
      </div>

      <div>
        <h2 className="mb-3 font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
          Backend &amp; Database Health
        </h2>
        {loading ? (
          <LoadingState label="Checking backend and MongoDB Atlas status..." />
        ) : error ? (
          <ErrorState
            title="Health check failed"
            message={error}
            onRetry={() => void loadHealth()}
          />
        ) : health ? (
          <SectionCard>
            <dl className="divide-y divide-slate-200 text-sm dark:divide-white/[0.07]">
              <div className="flex flex-col justify-between gap-1 py-3 first:pt-0 sm:flex-row sm:items-center">
                <dt className="font-medium text-slate-600 dark:text-[#A1AABD]">API Service</dt>
                <dd className="font-mono text-slate-900 dark:text-[#F8FAFC]">
                  {health.service} · {health.status === 'ok' ? 'Operational' : 'Degraded'}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                <dt className="font-medium text-slate-600 dark:text-[#A1AABD]">MongoDB Atlas</dt>
                <dd className="font-mono text-slate-900 dark:text-[#F8FAFC]">
                  {formatDatabaseStatus(health.database.status)}
                  {health.database.databaseName ? ` · ${health.database.databaseName}` : ''}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                <dt className="font-medium text-slate-600 dark:text-[#A1AABD]">Connection Details</dt>
                <dd className="text-slate-700 dark:text-[#CBD5E1]">{health.database.message}</dd>
              </div>
              <div className="flex flex-col justify-between gap-1 py-3 last:pb-0 sm:flex-row sm:items-center">
                <dt className="font-medium text-slate-600 dark:text-[#A1AABD]">Server AI Key Status</dt>
                <dd className="font-mono text-slate-900 dark:text-[#F8FAFC]">
                  {health.capabilities.aiConfigured ? 'Configured on server' : 'Not configured'}
                </dd>
              </div>
            </dl>
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}
