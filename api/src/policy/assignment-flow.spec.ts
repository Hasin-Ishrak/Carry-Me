import { PgDialect } from 'drizzle-orm/pg-core';

import {
  ASSIGNMENT_DECLINE_REASONS,
  type ParcelStatus,
  canRiderTransition,
} from '../common/domain';
import {
  can,
  scopeFor,
  type PolicyParcel,
  type PolicyUser,
  type RiderCandidate,
} from './parcel-policy';

const admin: PolicyUser = { id: 'admin-1', role: 'ADMIN' };
const merchant1: PolicyUser = { id: 'merchant-1', role: 'MERCHANT' };
const rider1: PolicyUser = { id: 'rider-1', role: 'RIDER' };
const rider2: PolicyUser = { id: 'rider-2', role: 'RIDER' };

const sameZoneRider: RiderCandidate = { id: 'rider-2', role: 'RIDER', zoneId: 'zone-1' };
const otherZoneRider: RiderCandidate = { id: 'rider-9', role: 'RIDER', zoneId: 'zone-2' };

const PRE_DELIVERY_STATUSES = [
  'PENDING',
  'APPROVED',
  'ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
] as const satisfies readonly ParcelStatus[];

const FINAL_STATUSES = ['DELIVERED', 'RETURNED', 'CANCELLED'] as const;

function parcel(overrides: Partial<PolicyParcel> = {}): PolicyParcel {
  return {
    id: 'parcel-1',
    merchantId: 'merchant-1',
    riderId: 'rider-1',
    zoneId: 'zone-1',
    status: 'APPROVED',
    ...overrides,
  };
}

describe('assignment flow policy', () => {
  describe('ADMIN assign', () => {
    it('assigns an APPROVED parcel to a rider in the same zone', () => {
      expect(
        can(admin, { kind: 'assign', rider: sameZoneRider }, parcel({ status: 'APPROVED' })),
      ).toBe(true);
    });

    it('re-offers an ASSIGNED parcel to a rider in the same zone', () => {
      expect(
        can(admin, { kind: 'assign', rider: sameZoneRider }, parcel({ status: 'ASSIGNED' })),
      ).toBe(true);
    });

    it('rejects a PENDING parcel', () => {
      expect(
        can(admin, { kind: 'assign', rider: sameZoneRider }, parcel({ status: 'PENDING' })),
      ).toBe(false);
    });

    it('rejects a parcel that is already moving', () => {
      for (const status of ['PICKED_UP', 'OUT_FOR_DELIVERY'] as const) {
        expect(
          can(admin, { kind: 'assign', rider: sameZoneRider }, parcel({ status })),
        ).toBe(false);
      }
    });

    it('allows a rider from another zone, including on re-offer', () => {
      expect(
        can(admin, { kind: 'assign', rider: otherZoneRider }, parcel({ status: 'APPROVED' })),
      ).toBe(true);
      expect(
        can(admin, { kind: 'assign', rider: otherZoneRider }, parcel({ status: 'ASSIGNED' })),
      ).toBe(true);
    });

    it('allows a rider with no zone', () => {
      expect(
        can(
          admin,
          { kind: 'assign', rider: { id: 'rider-3', role: 'RIDER', zoneId: null } },
          parcel({ status: 'APPROVED' }),
        ),
      ).toBe(true);
      expect(
        can(
          admin,
          { kind: 'assign', rider: { id: 'rider-3', role: 'RIDER', zoneId: null } },
          parcel({ status: 'ASSIGNED' }),
        ),
      ).toBe(true);
    });

    it('rejects a candidate who is not a rider', () => {
      expect(
        can(
          admin,
          { kind: 'assign', rider: { id: 'merchant-1', role: 'MERCHANT', zoneId: 'zone-1' } },
          parcel({ status: 'APPROVED' }),
        ),
      ).toBe(false);
      expect(
        can(
          admin,
          { kind: 'assign', rider: { id: 'admin-2', role: 'ADMIN', zoneId: 'zone-1' } },
          parcel({ status: 'ASSIGNED' }),
        ),
      ).toBe(false);
    });

    it('rejects non-admin actors', () => {
      expect(
        can(merchant1, { kind: 'assign', rider: sameZoneRider }, parcel({ status: 'APPROVED' })),
      ).toBe(false);
      expect(
        can(rider1, { kind: 'assign', rider: sameZoneRider }, parcel({ status: 'APPROVED' })),
      ).toBe(false);
    });

    it.each(FINAL_STATUSES)('cannot assign a %s parcel', (status) => {
      expect(can(admin, { kind: 'assign', rider: sameZoneRider }, parcel({ status }))).toBe(
        false,
      );
    });
  });

  describe('RIDER transitions', () => {
    it('gives no generic next status while ASSIGNED', () => {
      for (const target of [
        'PENDING',
        'APPROVED',
        'ASSIGNED',
        'PICKED_UP',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'FAILED',
        'RETURNED',
        'CANCELLED',
      ] as const) {
        expect(
          can(rider1, { kind: 'changeStatus', target }, parcel({ status: 'ASSIGNED' })),
        ).toBe(false);
        expect(canRiderTransition('ASSIGNED', target)).toBe(false);
      }
    });

    it('rejects ASSIGNED -> PICKED_UP as a generic transition', () => {
      expect(canRiderTransition('ASSIGNED', 'PICKED_UP')).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'PICKED_UP' },
          parcel({ status: 'ASSIGNED' }),
        ),
      ).toBe(false);
    });

    it('allows PICKED_UP -> OUT_FOR_DELIVERY', () => {
      expect(canRiderTransition('PICKED_UP', 'OUT_FOR_DELIVERY')).toBe(true);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'OUT_FOR_DELIVERY' },
          parcel({ status: 'PICKED_UP' }),
        ),
      ).toBe(true);
    });

    it('allows OUT_FOR_DELIVERY -> DELIVERED and -> FAILED', () => {
      for (const target of ['DELIVERED', 'FAILED'] as const) {
        expect(canRiderTransition('OUT_FOR_DELIVERY', target)).toBe(true);
        expect(
          can(
            rider1,
            { kind: 'changeStatus', target },
            parcel({ status: 'OUT_FOR_DELIVERY' }),
          ),
        ).toBe(true);
      }
    });

    it('gives FAILED no rider path back', () => {
      for (const target of [
        'PENDING',
        'APPROVED',
        'ASSIGNED',
        'PICKED_UP',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'RETURNED',
        'CANCELLED',
      ] as const) {
        expect(canRiderTransition('FAILED', target)).toBe(false);
        expect(can(rider1, { kind: 'changeStatus', target }, parcel({ status: 'FAILED' }))).toBe(
          false,
        );
      }
    });

    it('keeps the offered rider as the only actor who can move the parcel', () => {
      const moving = parcel({ status: 'PICKED_UP', riderId: rider1.id });
      expect(can(rider1, { kind: 'changeStatus', target: 'OUT_FOR_DELIVERY' }, moving)).toBe(
        true,
      );
      expect(can(rider2, { kind: 'changeStatus', target: 'OUT_FOR_DELIVERY' }, moving)).toBe(
        false,
      );

      const outForDelivery = parcel({ status: 'OUT_FOR_DELIVERY', riderId: rider1.id });
      expect(can(rider1, { kind: 'changeStatus', target: 'DELIVERED' }, outForDelivery)).toBe(
        true,
      );
      expect(can(rider2, { kind: 'changeStatus', target: 'DELIVERED' }, outForDelivery)).toBe(
        false,
      );
      expect(can(admin, { kind: 'changeStatus', target: 'DELIVERED' }, outForDelivery)).toBe(
        false,
      );
      expect(can(merchant1, { kind: 'changeStatus', target: 'DELIVERED' }, outForDelivery)).toBe(
        false,
      );
    });
  });

  describe('RIDER scope through the assignment lifecycle', () => {
    it.each(PRE_DELIVERY_STATUSES)(
      'shows the assigned rider their own %s parcel',
      (status) => {
        const assigned = parcel({ status, riderId: rider1.id });
        expect(can(rider1, { kind: 'read' }, assigned)).toBe(true);
        expect(can(rider2, { kind: 'read' }, assigned)).toBe(false);
      },
    );

    it('hides unassigned pre-delivery parcels from every rider', () => {
      for (const status of PRE_DELIVERY_STATUSES) {
        const unassigned = parcel({ status, riderId: null });
        expect(can(rider1, { kind: 'read' }, unassigned)).toBe(false);
        expect(can(rider2, { kind: 'read' }, unassigned)).toBe(false);
      }
    });

    it('scopes rider queries by riderId so another rider cannot read the parcel', () => {
      const dialect = new PgDialect();
      const riderOneScope = dialect.sqlToQuery(scopeFor(rider1)!);
      const riderTwoScope = dialect.sqlToQuery(scopeFor(rider2)!);

      expect(riderOneScope.sql).toContain('rider_id');
      expect(riderOneScope.params).toContain('rider-1');
      expect(riderTwoScope.params).toContain('rider-2');
      expect(riderTwoScope.params).not.toContain('rider-1');
    });

    it('leaves ADMIN unrestricted', () => {
      expect(scopeFor(admin)).toBeUndefined();
      expect(can(admin, { kind: 'read' }, parcel({ status: 'ASSIGNED', riderId: null }))).toBe(
        true,
      );
    });
  });

  describe('assignment decline reasons', () => {
    it('exports the agreed reason set', () => {
      expect(ASSIGNMENT_DECLINE_REASONS).toEqual([
        'TOO_MANY_PARCELS',
        'OUTSIDE_ROUTE',
        'OFF_DUTY',
        'OTHER',
      ]);
    });
  });
});
