'use client';

import { Hourglass, Timer } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { QueuedIntakeJob, Zone } from '@/lib/types';

/** mm:ss to `releaseAt`, or the release word once the countdown is spent. */
function releaseCountdown(releaseAt: string, now: number): string {
  const time = new Date(releaseAt).getTime();
  if (!Number.isFinite(time)) return '\u2014';

  const remaining = time - now;
  if (remaining <= 0) return 'releasing…';

  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Strip above the register that makes the merchant intake queue visible: how
 * many jobs are held back, what they contain, and when the worker releases them.
 */
export function ArrivingSoon({
  jobs,
  zones,
  now,
}: {
  jobs: QueuedIntakeJob[];
  zones: Zone[];
  now: number;
}) {
  if (jobs.length === 0) return null;

  const zoneName = (job: QueuedIntakeJob): string =>
    zones.find((zone) => zone.id === job.zoneId)?.name ?? 'Unlisted zone';

  const releasing = jobs.filter((job) => new Date(job.releaseAt).getTime() <= now).length;

  return (
    <div className="border-l-2 border-signal bg-signal-soft/40 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-signal-dark">
          <Hourglass aria-hidden="true" className="h-3 w-3" />
          Arriving soon
        </p>
        <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'} held
          {releasing > 0 ? ` · ${releasing} releasing` : ''}
        </p>
      </div>

      <ul className="mt-2 grid max-h-[164px] gap-1.5 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        {jobs.map((job) => {
          const ready = new Date(job.releaseAt).getTime() <= now;
          return (
            <li
              key={job.id}
              className={cn(
                'flex items-baseline justify-between gap-2 border bg-white/80 px-2 py-1.5',
                ready ? 'border-route/30' : 'border-ink/10',
              )}
            >
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-medium text-ink">
                  {job.trackingNo}
                </p>
                <p className="truncate text-[10px] leading-snug text-ink-muted">
                  {job.receiverName}
                  {' · '}
                  {zoneName(job)}
                  {job.area ? ` · ${job.area}` : ''}
                </p>
              </div>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums',
                  ready ? 'text-route-dark' : 'text-signal-dark',
                  job.state === 'delayed' && !ready && 'underline decoration-signal/50 underline-offset-2',
                )}
                title={job.state === 'delayed' ? 'Retried after an intake delay' : undefined}
              >
                <Timer aria-hidden="true" className="h-3 w-3" />
                {releaseCountdown(job.releaseAt, now)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
