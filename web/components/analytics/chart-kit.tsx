'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { gsap } from 'gsap';

import { EmptyState } from '@/components/empty-state';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { cn } from '@/lib/utils';

/** Shared palette for every analytics chart. Route, signal, delivery and ink only. */
export const CHART = {
  route: '#1457FF',
  routeDark: '#0B3BB5',
  routeMid: '#5E8BFF',
  signal: '#F0642D',
  signalDark: '#B8421A',
  delivery: '#17855B',
  ink: '#0C1B2A',
  inkMuted: '#54687A',
  fogDeep: '#E7EDE9',
  routeSoft: '#E6ECFF',
  signalSoft: '#FEEDE6',
  deliverySoft: '#E4F4EC',
  grid: 'rgba(12, 27, 42, 0.10)',
  faint: '#8FA3B3',
  pale: '#C3CDD6',
} as const;

export const AXIS_TICK = {
  stroke: CHART.inkMuted,
  tick: {
    fill: CHART.inkMuted,
    fontSize: 10,
    fontFamily: 'var(--font-plex-mono), Consolas, monospace',
  },
  tickLine: false,
  axisLine: false,
};

export const CHART_TOOLTIP: {
  contentStyle: CSSProperties;
  itemStyle: CSSProperties;
  labelStyle: CSSProperties;
} = {
  contentStyle: {
    background: '#FFFFFF',
    border: '1px solid rgba(12, 27, 42, 0.14)',
    borderRadius: 2,
    boxShadow: '0 16px 34px -22px rgba(12, 27, 42, 0.55)',
    padding: '8px 10px',
  },
  itemStyle: {
    color: CHART.ink,
    fontSize: 11,
    padding: 0,
    fontFamily: 'var(--font-plex-mono), Consolas, monospace',
  },
  labelStyle: {
    color: CHART.inkMuted,
    fontSize: 9,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    marginBottom: 4,
    fontFamily: 'var(--font-plex-mono), Consolas, monospace',
  },
};

const SHORT_DATE = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short' });
const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

export function shortDateLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return SHORT_DATE.format(new Date(year, month - 1, day, 12));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : SHORT_DATE.format(date);
}

export function formatCount(value: unknown): string {
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString() : '\u2014';
}

export function compactMoney(value: number): string {
  if (!Number.isFinite(value)) return '\u2014';
  return `\u09f3${COMPACT.format(value)}`;
}

export function truncateLabel(value: string, max = 18): string {
  return value.length > max ? `${value.slice(0, max - 1)}\u2026` : value;
}

export function ChartLegend({
  items,
  className,
}: {
  items: Array<{ label: string; color: string }>;
  className?: string;
}) {
  return (
    <ul
      aria-label="Chart series"
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', className)}
    >
      {items.map((item) => (
        <li
          key={item.label}
          className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted"
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function ChartCard({
  id,
  title,
  description,
  meta,
  empty = false,
  emptyTitle = 'Nothing to plot yet',
  emptyDescription,
  delay = 0,
  className,
  children,
}: {
  id: string;
  title: string;
  description: string;
  meta?: ReactNode;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduced) {
      gsap.set(node, { clearProps: 'transform,opacity' });
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        node,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', delay },
      );
    }, node);
    return () => ctx.revert();
  }, [reduced, delay]);

  return (
    <section
      ref={ref}
      aria-labelledby={id}
      className={cn('desk-panel flex flex-col p-5 sm:p-6', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2
            id={id}
            className="font-display text-lg font-semibold leading-tight tracking-tight text-ink"
          >
            {title}
          </h2>
          <p className="mt-1 max-w-md text-[12px] leading-relaxed text-ink-muted">{description}</p>
        </div>
        {meta}
      </div>
      <div className="mt-5 flex-1">
        {empty ? (
          <EmptyState compact title={emptyTitle} description={emptyDescription} />
        ) : (
          children
        )}
      </div>
    </section>
  );
}
