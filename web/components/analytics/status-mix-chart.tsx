'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

import { CHART, CHART_TOOLTIP, ChartCard, formatCount } from '@/components/analytics/chart-kit';
import { statusMeta } from '@/lib/status';
import type { AnalyticsStatusSlice, ParcelStatus } from '@/lib/types';

const STATUS_COLOR: Record<ParcelStatus, string> = {
  PENDING: CHART.inkMuted,
  APPROVED: CHART.route,
  ASSIGNED: CHART.signal,
  PICKED_UP: CHART.routeMid,
  OUT_FOR_DELIVERY: CHART.signal,
  DELIVERED: CHART.delivery,
  FAILED: CHART.signalDark,
  RETURNED: CHART.faint,
  CANCELLED: CHART.pale,
};

export function StatusMixChart({
  slices,
  delay,
}: {
  slices: AnalyticsStatusSlice[];
  delay?: number;
}) {
  const data = slices
    .filter((slice) => slice.count > 0)
    .map((slice) => ({
      status: slice.status,
      label: statusMeta(slice.status).label,
      color: STATUS_COLOR[slice.status] ?? CHART.inkMuted,
      count: slice.count,
    }));
  const total = data.reduce((sum, slice) => sum + slice.count, 0);

  return (
    <ChartCard
      id="status-mix-heading"
      title="Status distribution"
      description="Where every parcel in your manifest sits right now."
      delay={delay}
      empty={total === 0}
      emptyTitle="No parcels in this window"
      emptyDescription="Statuses appear once consignments are booked in the range."
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div
          role="img"
          aria-label={`Parcel status distribution across ${formatCount(total)} parcels`}
          className="relative h-[200px] w-full max-w-[220px] shrink-0"
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie
                data={data}
                dataKey="count"
                nameKey="label"
                innerRadius="58%"
                outerRadius="92%"
                paddingAngle={1.5}
                stroke="#FFFFFF"
                strokeWidth={1.5}
                startAngle={90}
                endAngle={-270}
              >
                {data.map((slice) => (
                  <Cell key={slice.status} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip
                {...CHART_TOOLTIP}
                formatter={(value, name) => [formatCount(value), String(name)]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          >
            <span className="font-mono text-[20px] font-medium leading-none tabular-nums text-ink">
              {formatCount(total)}
            </span>
            <span className="mt-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-muted">
              Parcels
            </span>
          </div>
        </div>

        <ul aria-label="Status breakdown" className="w-full min-w-0 space-y-1.5">
          {data.map((slice) => (
            <li
              key={slice.status}
              className="flex items-center justify-between gap-3 border-b border-ink/[0.07] pb-1.5 last:border-b-0"
            >
              <span className="flex min-w-0 items-center gap-2 text-[12px] text-ink">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate">{slice.label}</span>
              </span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                {formatCount(slice.count)}
                <span className="ml-1.5 text-[9px] text-ink-muted/70">
                  {total > 0 ? `${Math.round((slice.count / total) * 100)}%` : '\u2014'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}
