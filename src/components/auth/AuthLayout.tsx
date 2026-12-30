import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../BrandMark';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  sidePanel?: ReactNode;
  maxWidth?: 'md' | 'lg';
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  sidePanel,
  maxWidth = 'md',
}: AuthLayoutProps) {
  const containerWidth = sidePanel
    ? 'max-w-5xl'
    : maxWidth === 'lg'
      ? 'max-w-[520px]'
      : 'max-w-[460px]';

  return (
    <div className="cg-auth-canvas flex min-h-screen flex-col justify-between bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8 dark:bg-[#090D1A] dark:text-[#F8FAFC]">
      <header className={`mx-auto flex w-full ${containerWidth} items-center justify-between pt-1`}>
        <Link
          to="/login"
          className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8B5CF6]"
        >
          <BrandMark size="lg" />
        </Link>
        <Link
          to="/admin"
          className="text-xs font-medium text-slate-600 underline-offset-4 transition-colors hover:text-slate-900 hover:underline whitespace-nowrap shrink-0 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
        >
          Admin Portal
        </Link>
      </header>

      <main className={`mx-auto my-8 w-full ${containerWidth}`}>
        {sidePanel ? (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-6 dark:border-white/[0.08] dark:bg-[#151E33] dark:shadow-[0_20px_48px_rgba(0,0,0,0.34)]">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px] dark:text-[#F8FAFC] text-balance">
                  {title}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
                  {subtitle}
                </p>
              </div>

              <div className="mt-7">{children}</div>

              {footer ? (
                <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600 dark:border-white/[0.08] dark:text-[#A1AABD]">
                  {footer}
                </div>
              ) : null}
            </div>

            <div className="flex flex-col lg:col-span-6">{sidePanel}</div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-white/[0.08] dark:bg-[#151E33] dark:shadow-[0_20px_48px_rgba(0,0,0,0.34)]">
              <div className="text-center">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px] dark:text-[#F8FAFC] text-balance">
                  {title}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
                  {subtitle}
                </p>
              </div>

              <div className="mt-7">{children}</div>
            </div>

            {footer ? (
              <div className="text-center text-sm text-slate-600 dark:text-[#A1AABD]">
                {footer}
              </div>
            ) : null}
          </div>
        )}
      </main>

      <footer className={`mx-auto flex w-full ${containerWidth} flex-wrap items-center justify-center gap-x-3 gap-y-1 pb-1 text-center text-xs text-slate-500 dark:text-[#A1AABD]/75`}>
        <span>CampusGenie</span>
        <span aria-hidden="true">·</span>
        <span>Academic &amp; Campus Assistant</span>
        <span aria-hidden="true">·</span>
        <span>Automatic Language Detection</span>
      </footer>
    </div>
  );
}
