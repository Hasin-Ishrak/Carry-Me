'use client';

import {
  Bar,
  BarChart,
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
  formatCount,
  truncateLabel,
} from '@/components/analytics/chart-kit';
import type { AnalyticsAreaSlice } from '@/lib/types';

export function TopAreasChart({
  areas,
  delay,
}: {
  areas: AnalyticsAreaSlice[];
  delay?: number;
}) {
  const data = [...areas]
    .filter((area) => area.orders > 0)
    .sort((a, b) => b.orders - a.orders)
    .slice(0, 8)
    .map((area) => ({ area: area.area, orders: area.orders }));

  return (
    <ChartCard
      id="top-areas-heading"
      title="Top delivery areas"
      description="The eight busiest delivery zones in the selected range."
      delay={delay}
      empty={data.length === 0}
      emptyTitle="No delivery areas yet"
      emptyDescription="Zones appear once parcels start moving through the network."
    >
      <div
        role="img"
        aria-label={`Top ${data.length} delivery areas by parcel volume`}
        className="h-[264px] w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
            barCategoryGap={6}
          >
            <CartesianGrid stroke={CHART.grid} horizontal={false} />
            <XAxis type="number" allowDecimals={false} {...AXIS_TICK} />
            <YAxis
              type="category"
              dataKey="area"
              width={112}
              tickFormatter={(value) => truncateLabel(String(value), 16)}
              {...AXIS_TICK}
            />
            <Tooltip
              {...CHART_TOOLTIP}
              cursor={{ fill: 'rgba(184, 58, 46, 0.06)' }}
              formatter={(value) => [formatCount(value), 'Parcels']}
            />
            <Bar
              dataKey="orders"
              name="Parcels"
              fill={CHART.route}
              radius={[0, 2, 2, 0]}
              maxBarSize={18}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
