export const RIDER_PAY = { base: 40, boosted: 45, threshold: 10 } as const;

export interface DayEarnings {
  baseDeliveries: number;
  boostedDeliveries: number;
  earnings: number;
}

export function calculateDayEarnings(
  delivered: number,
  pay: { base: number; boosted: number; threshold: number } = RIDER_PAY,
): DayEarnings {
  const count = Number.isFinite(delivered) && delivered > 0 ? Math.floor(delivered) : 0;
  const baseDeliveries = Math.min(count, pay.threshold);
  const boostedDeliveries = Math.max(0, count - pay.threshold);
  const earnings = baseDeliveries * pay.base + boostedDeliveries * pay.boosted;
  return { baseDeliveries, boostedDeliveries, earnings };
}

export function dailyRate(delivered: number): number {
  const count = Number.isFinite(delivered) && delivered > 0 ? delivered : 0;
  return count > RIDER_PAY.threshold ? RIDER_PAY.boosted : RIDER_PAY.base;
}
