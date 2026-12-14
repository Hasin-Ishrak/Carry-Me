'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

import { CHART, CHART_TOOLTIP, ChartCard, formatCount } from '@/components/analytics/chart-kit';
import { formatMoney } from '@/lib/format';
import { paymentLabel } from '@/lib/status';
import type { AnalyticsPaymentSlice } from '@/lib/types';

const PAYMENT_COLOR: Record<string, string> = {
  PREPAID: CHART.delivery,
  COD: CHART.route,
};

export function PaymentMixChart({
  mix,
  delay,
}: {
  mix: AnalyticsPaymentSlice[];
  delay?: number;
}) {
  const data = mix
    .filter((slice) => slice.orders > 0)
    .map((slice) => ({
      paymentType: slice.paymentType,
      label: paymentLabel(slice.paymentType),
      color: PAYMENT_COLOR[slice.paymentType] ?? CHART.inkMuted,
      orders: slice.orders,
      amount: slice.amount,
    }));
  const totalOrders = data.reduce((sum, slice) => sum + slice.orders, 0);
  const totalAmount = data.reduce((sum, slice) => sum + slice.amount, 0);

  return (
    <ChartCard
      id="payment-mix-heading"
      title="Prepaid vs COD mix"
      description="Order count and collected value split by payment mode."
      delay={delay}
      empty={totalOrders === 0}
      emptyTitle="No payment split yet"
      emptyDescription="Prepaid and cash-on-delivery volumes appear once orders land in the range."
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div
          role="img"
          aria-label={`Payment mix across ${formatCount(totalOrders)} parcels: ${data
            .map((slice) => `${slice.label} ${formatCount(slice.orders)}`)
            .join(', ')}`}
          className="relative h-[200px] w-full max-w-[220px] shrink-0"
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie
                data={data}
                dataKey="orders"
                nameKey="label"
                innerRadius="58%"
                outerRadius="92%"
                paddingAngle={2}
                stroke="#FFFFFF"
                strokeWidth={1.5}
                startAngle={90}
                endAngle={-270}
              >
                {data.map((slice) => (
                  <Cell key={slice.paymentType} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip
                {...CHART_TOOLTIP}
                formatter={(value, name, item) => {
                  const amount = Number(item?.payload?.amount);
                  return [
                    `${formatCount(value)} orders \u00b7 ${formatMoney(amount)}`,
                    String(name),
                  ];
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          >
            <span className="font-mono text-[18px] font-medium leading-none tabular-nums text-ink">
              {formatMoney(totalAmount)}
            </span>
            <span className="mt-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-muted">
              Window value
            </span>
          </div>
        </div>

        <ul aria-label="Payment split" className="w-full min-w-0 space-y-2">
          {data.map((slice) => (
            <li
              key={slice.paymentType}
              className="border-b border-ink/[0.07] pb-2 last:border-b-0"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-ink">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate">{slice.label}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                  {formatCount(slice.orders)}
                  <span className="ml-1 text-[9px] text-ink-muted/70">
                    {totalOrders > 0 ? `${Math.round((slice.orders / totalOrders) * 100)}%` : '\u2014'}
                  </span>
                </span>
              </div>
              <p className="mt-1 pl-4 font-mono text-[10px] tabular-nums text-ink-muted">
                {formatMoney(slice.amount)} collected
              </p>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 pt-1">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
              Total collected
            </span>
            <span className="font-mono text-[11px] font-medium tabular-nums text-ink">
              {formatMoney(totalAmount)}
            </span>
          </li>
        </ul>
      </div>
    </ChartCard>
  );
}
