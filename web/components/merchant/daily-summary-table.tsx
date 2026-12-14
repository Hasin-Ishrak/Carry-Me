'use client';

import { useMemo } from 'react';
import { FileDown, ReceiptText } from 'lucide-react';

import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ManifestSkeleton } from '@/components/manifest-skeleton';
import { ManifestTable, type ManifestColumn } from '@/components/manifest-table';
import { Button } from '@/components/ui/button';
import { formatDate, formatMoney } from '@/lib/format';
import type { DailyReport } from '@/lib/types';

import { printDailyReports } from './daily-report-print';

const columns: ManifestColumn<DailyReport>[] = [
  {
    id: 'date',
    header: 'Date',
    primary: true,
    render: (report) => (
      <span className="font-mono text-[12px] font-medium text-ink">
        {formatDate(report.date)}
      </span>
    ),
  },
  {
    id: 'orders',
    header: 'Orders',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-ink">
        {report.totalOrders ?? 0}
      </span>
    ),
  },
  {
    id: 'delivered',
    header: 'Delivered',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-delivery-dark">
        {report.delivered ?? 0}
      </span>
    ),
  },
  {
    id: 'failed',
    header: 'Failed',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-signal-dark">
        {report.failed ?? 0}
      </span>
    ),
  },
  {
    id: 'revenue',
    header: 'Revenue',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-ink">
        {formatMoney(report.revenue)}
      </span>
    ),
  },
  {
    id: 'cod',
    header: 'COD collected',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-ink">
        {formatMoney(report.codCollected)}
      </span>
    ),
  },
  {
    id: 'topZone',
    header: 'Top zone',
    mobileSpan: 2,
    render: (report) =>
      report.topZone ? (
        <span className="text-sm text-ink">
          <span className="block truncate">{report.topZone}</span>
          {report.topZoneOrders !== undefined && report.topZoneOrders !== null && (
            <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-ink-muted">
              {report.topZoneOrders} {report.topZoneOrders === 1 ? 'order' : 'orders'}
            </span>
          )}
        </span>
      ) : (
        <span className="font-mono text-sm text-ink-muted">&mdash;</span>
      ),
  },
  {
    id: 'prepaid',
    header: 'Prepaid',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-ink-muted">
        {report.prepaidOrders ?? 0}
      </span>
    ),
  },
];

export function DailySummaryTable({
  reports,
  loading,
  error,
  onRetry,
}: {
  reports: DailyReport[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const sorted = useMemo(
    () =>
      [...reports].sort((a, b) => {
        const aTime = new Date(a.date).getTime();
        const bTime = new Date(b.date).getTime();
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      }),
    [reports],
  );

  if (loading && reports.length === 0) {
    return <ManifestSkeleton rows={4} />;
  }

  if (error && reports.length === 0) {
    return <ErrorState message={error} onRetry={onRetry} compact />;
  }

  if (sorted.length === 0) {
    return (
      <EmptyState
        compact
        icon={<ReceiptText />}
        title="No close-outs yet"
        description="Daily orders, revenue, COD and top-zone summaries appear here once the dispatch ledger closes a day."
      />
    );
  }

  return (
    <div className="space-y-2">
      {error && <ErrorState message={error} onRetry={onRetry} compact title="Summary refresh failed" />}
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-ink/10 pb-2">
        <div className="flex items-baseline gap-2">
          <span className="eyebrow">Ledger</span>
          <span className="font-mono text-[10px] tabular-nums text-ink-muted">
            {sorted.length} {sorted.length === 1 ? 'day' : 'days'}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => printDailyReports(sorted)}
          title="Open a print-ready A4 ledger and save it as PDF"
        >
          <FileDown className="size-3.5" aria-hidden="true" />
          Download all PDF
        </Button>
      </div>
      <ManifestTable
        rows={sorted}
        columns={columns}
        caption="Daily delivery, revenue and cash-on-delivery summaries"
        minWidthClass="min-w-[860px]"
        renderActions={(report) => (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => printDailyReports([report])}
            aria-label={`Download PDF for ${formatDate(report.date)}`}
            title="Download this close-out as PDF"
          >
            <FileDown className="size-3.5" aria-hidden="true" />
            PDF
          </Button>
        )}
      />
    </div>
  );
}
