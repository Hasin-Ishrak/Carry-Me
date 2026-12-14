'use client';

import { dayBreakdown } from '@/components/rider/earnings-kpi';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { RiderEarnings } from '@/lib/types';

const MAX_ROWS = 14;

export function EarningsDaysTable({
  daily,
  rates,
  className,
}: {
  daily: RiderEarnings['daily'];
  rates: RiderEarnings['rates'];
  className?: string;
}) {
  const newestFirst = [...daily].sort((a, b) => b.date.localeCompare(a.date));
  const withDeliveries = newestFirst.filter((day) => day.delivered > 0);
  const rows =
    withDeliveries.length > 0
      ? withDeliveries.slice(0, MAX_ROWS)
      : newestFirst.slice(0, 7);

  return (
    <section
      aria-labelledby="rider-earnings-days-heading"
      className={cn('desk-panel flex flex-col p-5 sm:p-6', className)}
    >
      <div>
        <h2
          id="rider-earnings-days-heading"
          className="font-display text-lg font-semibold leading-tight tracking-tight text-ink"
        >
          Recent days
        </h2>
        <p className="mt-1 max-w-md text-[12px] leading-relaxed text-ink-muted">
          Newest first, up to the last {MAX_ROWS} days with deliveries. Breakdown shows base and
          boosted stops.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="mt-5 border border-dashed border-ink/20 bg-white/50 px-4 py-6 text-center text-sm text-ink-muted">
          No earnings days to show yet.
        </p>
      ) : (
        <>
          <div className="mt-5 hidden sm:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Recent daily delivery earnings</caption>
              <thead>
                <tr className="border-b border-ink/15">
                  <th
                    scope="col"
                    className="py-2 pr-3 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-ink-muted"
                  >
                    Date
                  </th>
                  <th
                    scope="col"
                    className="py-2 pr-3 text-right font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-ink-muted"
                  >
                    Deliveries
                  </th>
                  <th
                    scope="col"
                    className="py-2 pr-3 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-ink-muted"
                  >
                    Breakdown
                  </th>
                  <th
                    scope="col"
                    className="py-2 text-right font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-ink-muted"
                  >
                    Earnings
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((day) => (
                  <tr
                    key={day.date}
                    className={cn(
                      'border-b border-ink/10 last:border-b-0',
                      day.delivered === 0 && 'text-ink-muted',
                    )}
                  >
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] tabular-nums text-ink">
                      {formatDate(day.date)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-[11px] tabular-nums">
                      {day.delivered}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-ink-muted">
                      {dayBreakdown(day, rates)}
                    </td>
                    <td
                      className={cn(
                        'whitespace-nowrap py-2.5 text-right font-mono text-[11px] font-medium tabular-nums',
                        day.delivered > 0 ? 'text-route' : 'text-ink-muted',
                      )}
                    >
                      {formatMoney(day.earnings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="mt-5 space-y-2 sm:hidden" aria-label="Recent daily delivery earnings">
            {rows.map((day) => (
              <li
                key={day.date}
                className={cn(
                  'border border-ink/10 bg-white/70 px-3 py-2.5',
                  day.delivered === 0 && 'bg-transparent',
                )}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-mono text-[11px] tabular-nums text-ink">
                    {formatDate(day.date)}
                  </p>
                  <p
                    className={cn(
                      'font-mono text-[13px] font-medium tabular-nums',
                      day.delivered > 0 ? 'text-route' : 'text-ink-muted',
                    )}
                  >
                    {formatMoney(day.earnings)}
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] text-ink-muted">
                  <span>
                    {day.delivered} {day.delivered === 1 ? 'delivery' : 'deliveries'}
                  </span>
                  <span>{dayBreakdown(day, rates)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
