'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { FileDown, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { printAnalyticsReport } from '@/components/analytics/analytics-print';
import { ErrorState } from '@/components/error-state';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ExportQuota, ExportReservation, MerchantAnalytics } from '@/lib/types';

export function ExportQuotaCard({
  quota,
  loading,
  error,
  analytics,
  onQuotaRefresh,
  onRetry,
  className,
  delay,
}: {
  quota: ExportQuota | null;
  loading: boolean;
  error: string | null;
  analytics: MerchantAnalytics | null;
  onQuotaRefresh: () => Promise<void>;
  onRetry: () => void;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [busy, setBusy] = useState(false);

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
        { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', delay: delay ?? 0 },
      );
    }, node);
    return () => ctx.revert();
  }, [reduced, delay]);

  const limit = quota && quota.limit > 0 ? quota.limit : 3;
  const remaining = quota ? Math.max(quota.remaining, 0) : 0;
  const used = quota ? Math.max(quota.used, 0) : 0;
  const percent = limit > 0 ? Math.min(Math.max((remaining / limit) * 100, 0), 100) : 0;
  const resetLabel = quota?.resetsAt ? formatDateTime(quota.resetsAt) : null;
  const exhausted = quota !== null && remaining <= 0;
  const disabled = busy || loading || !quota || exhausted || !analytics;

  async function handleExport() {
    if (!analytics || busy) return;
    setBusy(true);
    try {
      let reservation: ExportReservation;
      try {
        reservation = await api.reserveExport();
      } catch (cause) {
        toast.error('Export not started', { description: errorMessage(cause) });
        await onQuotaRefresh();
        return;
      }

      let opened = false;
      try {
        opened = printAnalyticsReport(analytics);
      } catch {
        opened = false;
      }

      if (!opened) {
        let released = false;
        try {
          await api.releaseExport(reservation.id);
          released = true;
        } catch {
          /* the slot reopens when the rolling window resets */
        }
        toast.error('Pop-up blocked', {
          description: released
            ? 'Allow pop-ups for Carry Me, then choose Download analytics PDF again. No export slot was used.'
            : 'Allow pop-ups for Carry Me, then choose Download analytics PDF again.',
        });
      } else {
        toast.success('Analytics report ready', {
          description: 'Save it as a PDF from the print dialog.',
        });
      }

      await onQuotaRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      ref={ref}
      aria-labelledby="export-quota-heading"
      className={cn('desk-panel flex flex-col p-5 sm:p-6', className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Export quota</p>
          <h2
            id="export-quota-heading"
            className="mt-2 font-display text-lg font-semibold leading-tight tracking-tight text-ink"
          >
            PDF reports
          </h2>
          <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-ink-muted">
            Each download opens a print-ready A4 sheet. Quota rolls over every{' '}
            {quota?.windowHours ?? 24} hours.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onRetry}
          disabled={loading}
          aria-label="Refresh export quota"
          className="shrink-0 text-ink-muted"
        >
          {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        </Button>
      </div>

      <div className="mt-5 flex-1">
        {error ? (
          <ErrorState compact title="Quota unavailable" message={error} onRetry={onRetry} />
        ) : loading && !quota ? (
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-1.5 w-full" />
            <Skeleton className="h-3 w-52" />
            <Skeleton className="mt-4 h-9 w-full" />
          </div>
        ) : quota ? (
          <>
            <p
              className="font-mono text-[22px] font-medium leading-none tabular-nums text-ink"
              aria-live="polite"
            >
              {remaining} of {limit} exports left
            </p>
            <Progress
              value={percent}
              aria-label={`${remaining} of ${limit} exports remaining`}
              className="mt-3 h-1.5"
            />
            <dl className="mt-3 grid grid-cols-2 gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
              <div>
                <dt className="sr-only">Exports used</dt>
                <dd>{used} used</dd>
              </div>
              <div className="text-right">
                <dt className="sr-only">Reset time</dt>
                <dd className="normal-case tracking-normal">
                  {resetLabel ? `Resets ${resetLabel}` : 'Reset time pending'}
                </dd>
              </div>
            </dl>

            <Button
              variant="default"
              size="sm"
              className="mt-4 w-full"
              onClick={() => void handleExport()}
              disabled={disabled}
            >
              {busy ? <Loader2 className="animate-spin" /> : <FileDown />}
              {busy ? 'Preparing report' : 'Download analytics PDF'}
            </Button>

            {exhausted && (
              <p className="mt-3 border-l-2 border-signal bg-signal-soft/60 px-3 py-2 text-[11px] leading-relaxed text-signal-dark">
                No export slots left.{' '}
                {resetLabel
                  ? `The next slot opens ${resetLabel}, when the ${quota.windowHours}-hour window rolls over.`
                  : `The next slot opens when the ${quota.windowHours}-hour window rolls over.`}
              </p>
            )}
            {!exhausted && !analytics && (
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                Waiting for analytics data
              </p>
            )}
            <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
              A blocked pop-up never uses a slot.
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}
