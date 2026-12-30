import type { ReactNode } from 'react';

interface SectionCardProps {
  children: ReactNode;
  className?: string;
}

export function SectionCard({ children, className = '' }: SectionCardProps) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-white/[0.08] dark:bg-[#151E33] dark:shadow-[0_10px_28px_rgba(0,0,0,0.22)] ${className}`}
    >
      {children}
    </section>
  );
}
