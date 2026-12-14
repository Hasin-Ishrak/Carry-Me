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
  formatCount,
  shortDateLabel,
} from '@/components/analytics/chart-kit';
import type { AnalyticsPoint } from '@/lib/types';

export function OrdersTrendChart({
  daily,
  delay,
}: {
  daily: AnalyticsPoint[];
  delay?: number;
}) {
  const data = daily.map((point) => ({
    label: shortDateLabel(point.date),
    orders: point.orders,
    delivered: point.delivered,
    failed: point.failed,
  }));
  const hasActivity = daily.some(
    (point) => point.orders > 0 || point.delivered > 0 || point.failed > 0,
  );

  return (
    <ChartCard
      id="orders-trend-heading"
      title="Orders per day"
      description="Booked consignments with delivered and failed outcomes, day by day."
      className="lg:col-span-2"
      delay={delay}
      empty={!hasActivity}
      emptyTitle="No orders in this window"
      emptyDescription="Book a consignment or widen the range to see the daily flow."
      meta={
        <ChartLegend
          items={[
            { label: 'Orders', color: CHART.route },
            { label: 'Delivered', color: CHART.delivery },
            { label: 'Failed', color: CHART.signal },
          ]}
        />
      }
    >
      <div
        role="img"
        aria-label={`Orders, delivered and failed parcels per day across the last ${daily.length} days`}
        className="h-[264px] w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="orders-area-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART.route} stopOpacity={0.22} />
                <stop offset="100%" stopColor={CHART.route} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="label" {...AXIS_TICK} minTickGap={28} />
            <YAxis allowDecimals={false} width={32} {...AXIS_TICK} />
            <Tooltip
              {...CHART_TOOLTIP}
              cursor={{ stroke: CHART.inkMuted, strokeDasharray: '3 3', strokeOpacity: 0.4 }}
              formatter={(value, name) => [formatCount(value), String(name)]}
            />
            <Area
              type="monotone"
              dataKey="orders"
              name="Orders"
              stroke={CHART.route}
              strokeWidth={2}
              fill="url(#orders-area-fill)"
              activeDot={{ r: 3, fill: CHART.route, stroke: '#FFFFFF', strokeWidth: 1 }}
              dot={false}
            />
            <Area
              type="monotone"
              dataKey="delivered"
              name="Delivered"
              stroke={CHART.delivery}
              strokeWidth={1.6}
              fill={CHART.deliverySoft}
              fillOpacity={0.45}
              activeDot={{ r: 3, fill: CHART.delivery, stroke: '#FFFFFF', strokeWidth: 1 }}
              dot={false}
            />
            <Area
              type="monotone"
              dataKey="failed"
              name="Failed"
              stroke={CHART.signal}
              strokeWidth={1.6}
              fill={CHART.signalSoft}
              fillOpacity={0.4}
              activeDot={{ r: 3, fill: CHART.signal, stroke: '#FFFFFF', strokeWidth: 1 }}
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
