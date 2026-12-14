'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import {
  AXIS_TICK,
  CHART,
  CHART_TOOLTIP,
  ChartCard,
  ChartLegend,
  compactMoney,
  shortDateLabel,
} from '@/components/analytics/chart-kit';
import { formatMoney } from '@/lib/format';
import type { AnalyticsPoint } from '@/lib/types';

function moneyTick(value: number): string {
  return compactMoney(value);
}

export function RevenueTrendChart({
  daily,
  delay,
}: {
  daily: AnalyticsPoint[];
  delay?: number;
}) {
  let running = 0;
  const data = daily.map((point) => {
    running += point.codCollected;
    return {
      label: shortDateLabel(point.date),
      codCollected: point.codCollected,
      cumulative: running,
    };
  });
  const hasMoney = daily.some((point) => point.codCollected > 0);

  return (
    <ChartCard
      id="revenue-trend-heading"
      title="Revenue and COD trend"
      description="Cash-on-delivery collected by riders each day, with the running window total. Amounts in BDT."
      className="lg:col-span-2"
      delay={delay}
      empty={!hasMoney}
      emptyTitle="No cash collected yet"
      emptyDescription="Delivered cash-on-delivery parcels feed this trend. Widen the range to look back further."
      meta={
        <ChartLegend
          items={[
            { label: 'COD collected', color: CHART.route },
            { label: 'Running total', color: CHART.delivery },
          ]}
        />
      }
    >
      <div
        role="img"
        aria-label={`Cash-on-delivery collected per day and the running total across the last ${daily.length} days, in BDT`}
        className="h-[248px] w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="cod-area-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART.route} stopOpacity={0.2} />
                <stop offset="100%" stopColor={CHART.route} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="label" {...AXIS_TICK} minTickGap={28} />
            <YAxis width={54} tickFormatter={moneyTick} {...AXIS_TICK} />
            <Tooltip
              {...CHART_TOOLTIP}
              cursor={{ stroke: CHART.inkMuted, strokeDasharray: '3 3', strokeOpacity: 0.4 }}
              formatter={(value, name) => [formatMoney(Number(value)), String(name)]}
            />
            <Area
              type="monotone"
              dataKey="codCollected"
              name="COD collected"
              stroke={CHART.route}
              strokeWidth={2}
              fill="url(#cod-area-fill)"
              dot={false}
              activeDot={{ r: 3, fill: CHART.route, stroke: '#FFFFFF', strokeWidth: 1 }}
            />
            <Area
              type="monotone"
              dataKey="cumulative"
              name="Running total"
              stroke={CHART.delivery}
              strokeWidth={1.6}
              strokeDasharray="4 3"
              fill="none"
              dot={false}
              activeDot={{ r: 3, fill: CHART.delivery, stroke: '#FFFFFF', strokeWidth: 1 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
