'use client';

import { useMemo } from 'react';
import { ReceiptText } from 'lucide-react';

import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ManifestSkeleton } from '@/components/manifest-skeleton';
import { ManifestTable, type ManifestColumn } from '@/components/manifest-table';
import { formatDate, formatMoney } from '@/lib/format';
import type { DailyReport } from '@/lib/types';

const columns: ManifestColumn<DailyReport>[] = [
  {
    id: 'date',
    header: 'Close-out date',
    primary: true,
    render: (report) => (
      <span className="font-mono text-[12px] font-medium text-ink">
        {formatDate(report.date)}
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
    id: 'cod',
    header: 'COD collected',
    render: (report) => (
      <span className="font-mono text-sm tabular-nums text-ink">
        {formatMoney(report.codCollected)}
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
        description="Daily delivery and COD summaries appear here once the dispatch ledger closes a day."
      />
    );
  }

  return (
    <div className="space-y-2">
      {error && <ErrorState message={error} onRetry={onRetry} compact title="Summary refresh failed" />}
      <ManifestTable
        rows={sorted}
        columns={columns}
        caption="Daily delivery and cash-on-delivery summaries"
        minWidthClass="min-w-[560px]"
      />
    </div>
  );
}
