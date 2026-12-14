'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MerchantAnalytics } from '@/lib/types';

type Tone = 'default' | 'route' | 'signal' | 'delivery' | 'muted';

const TONE: Record<Tone, string> = {
  default: 'text-ink',
  route: 'text-route',
  signal: 'text-signal-dark',
  delivery: 'text-delivery-dark',
  muted: 'text-ink-muted',
};

interface KpiItem {
  label: string;
  value: string;
  hint: string;
  tone: Tone;
}

export function KpiStrip({
  totals,
  className,
}: {
  totals: MerchantAnalytics['totals'];
  className?: string;
}) {
  const ref = useRef<HTMLDListElement | null>(null);
  const reduced = usePrefersReducedMotion();

  const rate = Number.isFinite(totals.successRate)
    ? `${Math.round(totals.successRate * 10) / 10}%`
    : '\u2014';

  const items: KpiItem[] = [
    { label: 'Orders', value: totals.orders.toLocaleString(), hint: 'Booked', tone: 'default' },
    {
      label: 'Delivered',
      value: totals.delivered.toLocaleString(),
      hint: 'Handed over',
      tone: 'delivery',
    },
    {
      label: 'Failed',
      value: totals.failed.toLocaleString(),
      hint: 'Attempts failed',
      tone: 'signal',
    },
    { label: 'Success rate', value: rate, hint: 'Of total orders', tone: 'delivery' },
    { label: 'Revenue', value: formatMoney(totals.revenue), hint: 'Order value', tone: 'route' },
    {
      label: 'COD collected',
      value: formatMoney(totals.codCollected),
      hint: 'Cash reconciled',
      tone: 'delivery',
    },
    {
      label: 'Prepaid',
      value: totals.prepaid.toLocaleString(),
      hint: 'Paid upfront',
      tone: 'muted',
    },
  ];

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const cells = node.querySelectorAll<HTMLElement>('[data-kpi]');
    if (reduced) {
      gsap.set(cells, { clearProps: 'transform,opacity' });
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cells,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', stagger: 0.045 },
      );
    }, node);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <dl
      ref={ref}
      aria-label="Analytics totals"
      className={cn(
        'grid grid-cols-2 divide-x divide-y divide-ink/10 overflow-hidden border-y border-ink/15 bg-white/60 sm:grid-cols-4',
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} data-kpi className="min-w-0 px-4 py-3">
          <dt className="eyebrow text-[9px]">{item.label}</dt>
          <dd
            className={cn(
              'mt-1.5 truncate font-mono text-[19px] font-medium leading-none tabular-nums sm:text-[21px]',
              TONE[item.tone],
            )}
          >
            {item.value}
          </dd>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
            {item.hint}
          </p>
        </div>
      ))}
    </dl>
  );
}
