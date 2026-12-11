import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden border border-dashed border-ink/20 bg-white/50 px-6 text-center',
        compact ? 'py-8' : 'py-14',
        className,
      )}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px route-rule opacity-50" />
      {icon && (
        <div className="mb-4 flex h-11 w-11 items-center justify-center border border-ink/10 bg-white text-ink-muted shadow-stamp [&_svg]:h-5 [&_svg]:w-5">
          {icon}
        </div>
      )}
      <p className="font-display text-lg font-semibold text-ink">{title}</p>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-muted">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
      <div aria-hidden="true" className="mt-6 flex items-center gap-1.5">
        <span className="h-1 w-1 rounded-full bg-route/50" />
        <span className="h-px w-10 border-t border-dashed border-ink/20" />
        <span className="h-1 w-1 rounded-full bg-signal/60" />
      </div>
    </div>
  );
}
