import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

function HeaderRoute() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 92"
      className="pointer-events-none absolute right-0 top-1 hidden h-24 w-60 text-ink/15 md:block"
    >
      <path
        d="M4 72C40 72 54 22 104 22c44 0 46 46 88 46 20 0 32-10 44-26"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="3 5"
      />
      <circle cx="4" cy="72" r="3" fill="#1457FF" opacity="0.55" />
      <circle cx="104" cy="22" r="3" fill="currentColor" />
      <circle cx="192" cy="68" r="3" fill="#F0642D" opacity="0.7" />
    </svg>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('relative border-b border-ink/15 pb-6', className)}>
      <HeaderRoute />
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-3 font-display text-[2rem] font-semibold leading-[1.03] tracking-[-0.025em] text-ink sm:text-[2.6rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-[15px]">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}
