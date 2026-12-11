import { cn } from '@/lib/utils';

export interface StatItem {
  label: string;
  value: string | number;
  tone?: 'default' | 'route' | 'signal' | 'delivery' | 'muted';
  hint?: string;
}

const TONE: Record<NonNullable<StatItem['tone']>, string> = {
  default: 'text-ink',
  route: 'text-route',
  signal: 'text-signal-dark',
  delivery: 'text-delivery-dark',
  muted: 'text-ink-muted',
};

export function StatStrip({
  items,
  className,
  columns = 4,
}: {
  items: StatItem[];
  className?: string;
  columns?: 2 | 3 | 4;
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-2 divide-x divide-y divide-ink/10 overflow-hidden border-y border-ink/15 bg-white/60 sm:divide-y-0',
        columns === 3 ? 'sm:grid-cols-3' : columns === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-4',
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            'px-4 py-3',
            columns === 3 && index === items.length - 1 && 'col-span-2 sm:col-span-1',
          )}
        >
          <dt className="eyebrow text-[9px]">{item.label}</dt>
          <dd
            className={cn(
              'mt-1.5 font-mono text-[22px] font-medium leading-none tabular-nums',
              TONE[item.tone ?? 'default'],
            )}
          >
            {item.value}
          </dd>
          {item.hint && (
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
              {item.hint}
            </p>
          )}
        </div>
      ))}
    </dl>
  );
}
