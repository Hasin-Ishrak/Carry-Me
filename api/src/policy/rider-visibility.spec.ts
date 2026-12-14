import { PgDialect } from 'drizzle-orm/pg-core';

import { scopeFor } from './parcel-policy';
import { can, type PolicyParcel, type PolicyUser } from './parcel-policy';

const riderOne: PolicyUser = { id: 'rider-1', role: 'RIDER' };
const riderTwo: PolicyUser = { id: 'rider-2', role: 'RIDER' };

const parcel: PolicyParcel = {
  id: 'parcel-1',
  merchantId: 'merchant-1',
  riderId: 'rider-1',
  zoneId: 'zone-1',
  status: 'OUT_FOR_DELIVERY',
};

describe('rider visibility regression', () => {
  it('scopes every rider query to their own riderId', () => {
    const dialect = new PgDialect();
    const first = dialect.sqlToQuery(scopeFor(riderOne)!);
    const second = dialect.sqlToQuery(scopeFor(riderTwo)!);

    expect(first.sql).toContain('rider_id');
    expect(first.params).toContain('rider-1');
    expect(second.params).toContain('rider-2');
    expect(second.params).not.toContain('rider-1');
  });

  it('denies read and status changes for a rider who is not assigned', () => {
    expect(can(riderOne, { kind: 'read' }, parcel)).toBe(true);
    expect(can(riderTwo, { kind: 'read' }, parcel)).toBe(false);
    expect(can(riderTwo, { kind: 'read' }, { ...parcel, riderId: null })).toBe(false);
    expect(can(riderTwo, { kind: 'changeStatus', target: 'DELIVERED' }, parcel)).toBe(false);
  });

  it('leaves admin and merchant scopes unchanged', () => {
    expect(scopeFor({ id: 'admin-1', role: 'ADMIN' })).toBeUndefined();
    const dialect = new PgDialect();
    const merchantScope = dialect.sqlToQuery(
      scopeFor({ id: 'merchant-1', role: 'MERCHANT' })!,
    );
    expect(merchantScope.sql).toContain('merchant_id');
    expect(merchantScope.params).toContain('merchant-1');
  });
});
