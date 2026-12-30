import { useId } from 'react';

export function BrandMark({ compact = false, size = 'md' }: { compact?: boolean; size?: 'md' | 'lg' }) {
  const gradId = useId();
  const px = size === 'lg' ? 36 : 30;

  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={px}
        height={px}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 shadow-sm rounded-[9px]"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill={`url(#${gradId})`} />
        <path
          d="M8.5 12.2L16 8.2L23.5 12.2L16 16.2L8.5 12.2Z"
          stroke="#F8FAFC"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M11 13.8V19.2C11 20.8 13.2 22.2 16 22.2C18.8 22.2 21 20.8 21 19.2V13.8"
          stroke="#F8FAFC"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M23.5 13V18.4"
          stroke="#F8FAFC"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <span
          className={`font-display font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap shrink-0 ${
            size === 'lg' ? 'text-xl' : 'text-[17px]'
          }`}
        >
          CampusGenie
        </span>
      )}
    </div>
  );
}
