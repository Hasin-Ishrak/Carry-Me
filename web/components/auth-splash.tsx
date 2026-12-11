import { cn } from '@/lib/utils';

import { Brand } from './brand';

export function AuthSplash({ label = 'Connecting to the dispatch desk' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-fog px-6">
      <Brand href={undefined} />
      <div className="flex items-center gap-3" role="status" aria-live="polite">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-signal-pulse rounded-full bg-signal" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-signal" />
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-muted">
          {label}
        </span>
      </div>
      <div className={cn('route-rule w-40 opacity-60')} />
    </div>
  );
}
