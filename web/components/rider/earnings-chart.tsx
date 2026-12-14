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
  ChartLegend,
  compactMoney,
  shortDateLabel,
} from '@/components/analytics/chart-kit';
import { dayBreakdown } from '@/components/rider/earnings-kpi';
import { formatMoney } from '@/lib/format';
import type { RiderEarnings, RiderEarningsDay } from '@/lib/types';

interface ChartDatum {
  date: string;
  label: string;
  day: RiderEarningsDay;
  basePay: number;
  boostedPay: number;
  earnings: number;
}

function EarningsTooltip({
  active,
  payload,
  rates,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ChartDatum }>;
  rates: RiderEarnings['rates'];
}) {
  const datum = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!datum) return null;
  return (
    <div
      style={CHART_TOOLTIP.contentStyle}
      className="font-mono text-[11px] text-ink"
    >
      <p
        style={{
          ...CHART_TOOLTIP.labelStyle,
          marginBottom: 4,
        }}
      >
        {datum.label}
      </p>
      <p className="font-semibold tabular-nums">{formatMoney(datum.earnings)}</p>
      <p className="mt-0.5 text-[10px] text-ink-muted">
        {datum.day.delivered} {datum.day.delivered === 1 ? 'delivery' : 'deliveries'} ·{' '}
        {dayBreakdown(datum.day, rates)}
      </p>
      {datum.day.boostedDeliveries > 0 && (
        <p className="mt-0.5 text-[10px] text-ink-muted">
          {datum.day.boostedDeliveries} boosted at {formatMoney(rates.boosted)}
        </p>
      )}
    </div>
  );
}

export function EarningsChart({
  daily,
  rates,
  delay,
  className,
}: {
  daily: RiderEarningsDay[];
  rates: RiderEarnings['rates'];
  delay?: number;
  className?: string;
}) {
  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  const data: ChartDatum[] = sorted.map((day) => {
    const basePay = day.baseDeliveries * rates.base;
    const boostedPay = day.boostedDeliveries * rates.boosted;
    return {
      date: day.date,
      label: shortDateLabel(day.date),
      day,
      basePay,
      boostedPay,
      earnings: day.earnings,
    };
  });
  const hasActivity = daily.some((point) => point.earnings > 0 || point.delivered > 0);

  return (
    <ChartCard
      id="rider-earnings-heading"
      title="Daily earnings"
      description={`Pay per day across the selected window. ${formatMoney(
        rates.base,
      )} per delivery, ${formatMoney(rates.boosted)} after ${rates.threshold} in a day.`}
      className={className}
      delay={delay}
      empty={!hasActivity}
      emptyTitle="No deliveries in this window"
      emptyDescription="Delivered stops feed this chart. Widen the range or finish a delivery to see earnings here."
      meta={
        <ChartLegend
          items={[
            { label: `Base ${formatMoney(rates.base)}`, color: CHART.route },
            { label: `Boosted ${formatMoney(rates.boosted)}`, color: CHART.signal },
          ]}
        />
      }
    >
      <div
        role="img"
        aria-label={`Daily delivery earnings in BDT across the last ${daily.length} days, split into base and boosted deliveries`}
        className="h-[264px] w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="label" {...AXIS_TICK} minTickGap={28} />
            <YAxis width={54} tickFormatter={(value: number) => compactMoney(value)} {...AXIS_TICK} />
            <Tooltip
              {...CHART_TOOLTIP}
              cursor={{ fill: 'rgba(12, 27, 42, 0.04)' }}
              content={<EarningsTooltip rates={rates} />}
            />
            <Bar
              dataKey="basePay"
              name={`Base ${formatMoney(rates.base)}`}
              stackId="pay"
              fill={CHART.route}
              maxBarSize={28}
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="boostedPay"
              name={`Boosted ${formatMoney(rates.boosted)}`}
              stackId="pay"
              fill={CHART.signal}
              maxBarSize={28}
              radius={[2, 2, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
