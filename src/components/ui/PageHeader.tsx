import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-white/[0.08]">
      <div className="max-w-2xl">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px] dark:text-[#F8FAFC] text-balance">
          {title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
          {description}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
