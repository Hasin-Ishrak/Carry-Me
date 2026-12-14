import { calculateDayEarnings, dailyRate, RIDER_PAY } from './earnings';

describe('rider earnings', () => {
  it('exposes the pay table', () => {
    expect(RIDER_PAY).toEqual({ base: 40, boosted: 45, threshold: 10 });
  });

  it.each([
    [0, 0, 0, 0],
    [10, 10, 0, 400],
    [11, 10, 1, 445],
    [15, 10, 5, 625],
    [25, 10, 15, 1075],
  ])('pays %i delivered as %i base, %i boosted, %i total', (delivered, base, boosted, total) => {
    expect(calculateDayEarnings(delivered)).toEqual({
      baseDeliveries: base,
      boostedDeliveries: boosted,
      earnings: total,
    });
  });

  it('guards negative and NaN input', () => {
    expect(calculateDayEarnings(-5)).toEqual({
      baseDeliveries: 0,
      boostedDeliveries: 0,
      earnings: 0,
    });
    expect(calculateDayEarnings(Number.NaN)).toEqual({
      baseDeliveries: 0,
      boostedDeliveries: 0,
      earnings: 0,
    });
  });

  it('reports daily rate with boost above threshold', () => {
    expect(dailyRate(0)).toBe(40);
    expect(dailyRate(10)).toBe(40);
    expect(dailyRate(11)).toBe(45);
    expect(dailyRate(25)).toBe(45);
  });
});
