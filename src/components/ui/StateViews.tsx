import type { ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#151E33]"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-[#F8FAFC]">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#8B5CF6] dark:border-white/15 dark:border-t-[#8B5CF6]" />
        <span>{label}</span>
      </div>
      <div className="space-y-2.5 pt-1">
        <div className="h-3.5 w-3/4 animate-pulse rounded-md bg-slate-100 dark:bg-white/[0.06]" />
        <div className="h-3.5 w-1/2 animate-pulse rounded-md bg-slate-100 dark:bg-white/[0.06]" />
      </div>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50/80 p-5 sm:p-6 dark:border-red-500/25 dark:bg-red-950/25"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-sm font-semibold text-red-900 dark:text-red-200">
            {title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-red-800 dark:text-red-300/90">{message}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-medium text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:border-red-500/30 dark:bg-[#1B2640] dark:text-red-200 dark:hover:bg-red-950/50"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#151E33]">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-violet-600 dark:border-white/[0.08] dark:bg-[#1B2640] dark:text-[#A78BFA]">
        {icon}
      </div>
      <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC] text-balance">
        {title}
      </h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
