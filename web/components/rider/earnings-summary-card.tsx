'use client';

import Link from 'next/link';
import { ArrowRight, RefreshCw, Wallet } from 'lucide-react';

import { rateHintText } from '@/components/rider/earnings-kpi';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { RiderEarnings } from '@/lib/types';

export function EarningsSummaryCard({
  data,
  loading,
  error,
  onRetry,
  className,
}: {
  data: RiderEarnings | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}) {
  const boostedActive = data ? data.totals.remainingToTier === 0 : false;

  return (
    <section
      aria-labelledby="rider-earnings-summary-heading"
      className={cn('desk-panel p-4 sm:p-5', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center border border-route/25 bg-route-soft/60 text-route"
          >
            <Wallet className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="eyebrow text-[9px]">Rider earnings</p>
            <h2
              id="rider-earnings-summary-heading"
              className="font-display text-base font-semibold leading-tight tracking-tight text-ink"
            >
              Earnings today
            </h2>
          </div>
        </div>
        <Link
          href="/rider/earnings"
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-route hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route"
        >
          Earnings details
          <ArrowRight aria-hidden="true" className="h-3 w-3" />
        </Link>
      </div>

      {loading && !data ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="h-2 w-16" />
              <Skeleton className="mt-2 h-5 w-20" />
            </div>
          ))}
        </div>
      ) : error && !data ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
          <span>{error}</span>
          <Button variant="outline" size="xs" onClick={onRetry}>
            <RefreshCw />
            Retry
          </Button>
        </div>
      ) : data ? (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <div>
              <dt className="eyebrow text-[9px]">Today&apos;s earnings</dt>
              <dd className="mt-1 font-mono text-[22px] font-semibold leading-none tabular-nums text-route">
                {formatMoney(data.totals.todayEarnings)}
              </dd>
            </div>
            <div>
              <dt className="eyebrow text-[9px]">Delivered today</dt>
              <dd className="mt-1 font-mono text-[22px] font-medium leading-none tabular-nums text-ink">
                {data.totals.todayDelivered.toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="eyebrow text-[9px]">Current rate</dt>
              <dd className="mt-1 font-mono text-[22px] font-medium leading-none tabular-nums text-ink">
                {formatMoney(data.totals.todayRate)}
              </dd>
            </div>
          </dl>
          <p
            className={cn(
              'mt-3 border-l-[3px] px-2.5 py-1.5 font-mono text-[10px] leading-snug',
              boostedActive
                ? 'border-l-delivery bg-delivery-soft/60 text-delivery-dark'
                : 'border-l-route bg-route-soft/60 text-route-dark',
            )}
          >
            {rateHintText(data.totals.remainingToTier, data.rates.boosted)}
          </p>
        </>
      ) : null}
    </section>
  );
}
