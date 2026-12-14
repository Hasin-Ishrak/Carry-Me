'use client';

import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { RiderEarnings } from '@/lib/types';

/** Plain-language tier hint shown to the rider for today's delivery rate. */
export function rateHintText(remainingToTier: number, boostedRate: number): string {
  if (remainingToTier > 0) {
    return `Next ${formatMoney(boostedRate)} delivery in ${remainingToTier} more ${
      remainingToTier === 1 ? 'delivery' : 'deliveries'
    } today.`;
  }
  return `${formatMoney(boostedRate)} rate active — rest of today's deliveries earn ${formatMoney(
    boostedRate,
  )} each.`;
}

/** Plain-language breakdown for one day, e.g. `10 × ৳40 + 1 × ৳45`. */
export function dayBreakdown(day: RiderEarnings['daily'][number], rates: RiderEarnings['rates']): string {
  if (day.delivered === 0) return 'No deliveries';
  if (day.boostedDeliveries > 0) {
    return `${day.baseDeliveries} × ${formatMoney(rates.base)} + ${day.boostedDeliveries} × ${formatMoney(
      rates.boosted,
    )}`;
  }
  return `${day.baseDeliveries} × ${formatMoney(rates.base)}`;
}

export function EarningsKpi({
  totals,
  rates,
  className,
}: {
  totals: RiderEarnings['totals'];
  rates: RiderEarnings['rates'];
  className?: string;
}) {
  const hint = rateHintText(totals.remainingToTier, rates.boosted);
  const boostedActive = totals.remainingToTier === 0;

  return (
    <div className={cn('space-y-4', className)}>
      <dl
        aria-label="Earnings summary"
        className="grid grid-cols-2 divide-x divide-y divide-ink/10 overflow-hidden border-y border-ink/15 bg-white/60 sm:grid-cols-4 sm:divide-y-0"
      >
        <div className="min-w-0 px-4 py-4">
          <dt className="eyebrow text-[9px]">Today&apos;s earnings</dt>
          <dd className="mt-1.5 font-mono text-[28px] font-semibold leading-none tabular-nums text-route sm:text-[32px]">
            {formatMoney(totals.todayEarnings)}
          </dd>
          <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
            {formatMoney(totals.todayRate)} per delivery now
          </p>
        </div>
        <div className="min-w-0 px-4 py-4">
          <dt className="eyebrow text-[9px]">Deliveries today</dt>
          <dd className="mt-1.5 font-mono text-[22px] font-medium leading-none tabular-nums text-ink sm:text-[24px]">
            {totals.todayDelivered.toLocaleString()}
          </dd>
          <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
            {boostedActive
              ? `Earning ${formatMoney(rates.boosted)} each`
              : `First ${rates.threshold} at ${formatMoney(rates.base)}`}
          </p>
        </div>
        <div className="min-w-0 px-4 py-4">
          <dt className="eyebrow text-[9px]">Period earnings</dt>
          <dd className="mt-1.5 font-mono text-[22px] font-medium leading-none tabular-nums text-ink sm:text-[24px]">
            {formatMoney(totals.earnings)}
          </dd>
          <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
            Selected window
          </p>
        </div>
        <div className="min-w-0 px-4 py-4">
          <dt className="eyebrow text-[9px]">Period deliveries</dt>
          <dd className="mt-1.5 font-mono text-[22px] font-medium leading-none tabular-nums text-ink sm:text-[24px]">
            {totals.delivered.toLocaleString()}
          </dd>
          <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
            {formatMoney(rates.base)} base / {formatMoney(rates.boosted)} boosted
          </p>
        </div>
      </dl>

      <p
        role="status"
        className={cn(
          'border-l-[3px] px-3 py-2 font-mono text-[11px] leading-snug',
          boostedActive
            ? 'border-l-delivery bg-delivery-soft/60 text-delivery-dark'
            : 'border-l-route bg-route-soft/60 text-route-dark',
        )}
      >
        {hint}
      </p>
    </div>
  );
}
