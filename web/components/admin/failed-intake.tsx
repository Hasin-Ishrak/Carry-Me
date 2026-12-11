'use client';

import { AlertOctagon, Inbox } from 'lucide-react';

import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ManifestSkeleton } from '@/components/manifest-skeleton';
import { ManifestTable, type ManifestColumn } from '@/components/manifest-table';
import { TrackingLink } from '@/components/tracking-link';
import { Badge } from '@/components/ui/badge';
import { formatDateTime, jobTimestamp } from '@/lib/format';
import type { FailedIntakeJob } from '@/lib/types';

const columns: ManifestColumn<FailedIntakeJob>[] = [
  {
    id: 'tracking',
    header: 'Waybill',
    primary: true,
    render: (job) => {
      const trackingNo =
        job.data && typeof job.data === 'object' && typeof job.data.trackingNo === 'string'
          ? job.data.trackingNo
          : undefined;
      return trackingNo ? (
        <TrackingLink parcel={{ trackingNo, id: job.id }} />
      ) : (
        <span className="font-mono text-[10px] text-ink-muted">
          Job {job.id.slice(0, 10)}
        </span>
      );
    },
  },
  {
    id: 'receiver',
    header: 'Receiver',
    mobileSpan: 2,
    render: (job) => {
      const receiverName =
        job.data && typeof job.data === 'object' && typeof job.data.receiverName === 'string'
          ? job.data.receiverName
          : null;
      return (
        <span className="block max-w-[220px] truncate text-[12px] text-ink">
          {receiverName ?? '\u2014'}
        </span>
      );
    },
  },
  {
    id: 'reason',
    header: 'Failure reason',
    mobileSpan: 2,
    render: (job) => (
      <span
        className="line-clamp-2 block max-w-[300px] text-[11px] leading-snug text-signal-dark"
        title={job.failedReason ?? undefined}
      >
        {job.failedReason?.trim() || 'No reason recorded'}
      </span>
    ),
  },
  {
    id: 'attempts',
    header: 'Attempts',
    render: (job) => (
      <Badge variant={(job.attemptsMade ?? 0) >= 3 ? 'warning' : 'secondary'}>
        {job.attemptsMade ?? 0}
      </Badge>
    ),
  },
  {
    id: 'failedAt',
    header: 'Failed at',
    render: (job) => (
      <span className="whitespace-nowrap font-mono text-[10px] text-ink-muted">
        {formatDateTime(jobTimestamp(job.timestamp))}
      </span>
    ),
  },
];

export function FailedIntake({
  jobs,
  loading,
  error,
  onRetry,
}: {
  jobs: FailedIntakeJob[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading && jobs.length === 0) {
    return <ManifestSkeleton rows={3} />;
  }

  if (error && jobs.length === 0) {
    return (
      <ErrorState
        message={error}
        title="Could not load failed intake"
        onRetry={onRetry}
      />
    );
  }

  if (jobs.length === 0) {
    return (
      <EmptyState
        compact
        icon={<Inbox />}
        title="Intake queue is clean"
        description="No failed BullMQ intake jobs. New failures will surface here with the tracking number and reason."
      />
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <ErrorState message={error} onRetry={onRetry} compact title="Intake refresh failed" />
      )}
      <div className="flex items-start gap-2 border-l-2 border-signal bg-signal-soft/40 px-3 py-2">
        <AlertOctagon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal-dark" />
        <p className="text-[11px] leading-relaxed text-ink-muted">
          {jobs.length} failed {jobs.length === 1 ? 'job is' : 'jobs are'} held in the
          intake queue. Inspect the payload and reason before replaying the batch.
        </p>
      </div>
      <ManifestTable
        rows={jobs}
        columns={columns}
        caption="Failed parcel intake jobs"
        minWidthClass="min-w-[820px]"
      />
    </div>
  );
}
