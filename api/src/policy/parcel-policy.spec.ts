import { db } from '../db/client';
import { parcels } from '../db/schema';
import {
  can,
  scopeFor,
  type PolicyParcel,
  type PolicyUser,
  type RiderCandidate,
} from './parcel-policy';

const admin: PolicyUser = { id: 'admin-1', role: 'ADMIN' };
const merchant1: PolicyUser = { id: 'merchant-1', role: 'MERCHANT' };
const merchant2: PolicyUser = { id: 'merchant-2', role: 'MERCHANT' };
const rider1: PolicyUser = { id: 'rider-1', role: 'RIDER' };
const rider2: PolicyUser = { id: 'rider-2', role: 'RIDER' };

const riderCandidate: RiderCandidate = {
  id: 'rider-1',
  role: 'RIDER',
  zoneId: 'zone-1',
};
const otherZoneRider: RiderCandidate = {
  id: 'rider-9',
  role: 'RIDER',
  zoneId: 'zone-2',
};

function parcel(overrides: Partial<PolicyParcel> = {}): PolicyParcel {
  return {
    id: 'parcel-1',
    merchantId: 'merchant-1',
    riderId: 'rider-1',
    zoneId: 'zone-1',
    status: 'PENDING',
    ...overrides,
  };
}

describe('parcel policy', () => {
  describe('read', () => {
    it('lets ADMIN read any parcel', () => {
      expect(can(admin, { kind: 'read' }, parcel())).toBe(true);
      expect(
        can(admin, { kind: 'read' }, parcel({ merchantId: 'other', riderId: null })),
      ).toBe(true);
    });

    it('lets MERCHANT read only their own parcels', () => {
      expect(can(merchant1, { kind: 'read' }, parcel())).toBe(true);
      expect(can(merchant2, { kind: 'read' }, parcel())).toBe(false);
    });

    it('lets RIDER read only assigned parcels', () => {
      expect(can(rider1, { kind: 'read' }, parcel())).toBe(true);
      expect(can(rider2, { kind: 'read' }, parcel())).toBe(false);
      expect(can(rider2, { kind: 'read' }, parcel({ riderId: null }))).toBe(false);
    });

    it('keeps final parcels readable', () => {
      expect(can(merchant1, { kind: 'read' }, parcel({ status: 'DELIVERED' }))).toBe(true);
      expect(can(rider1, { kind: 'read' }, parcel({ status: 'RETURNED' }))).toBe(true);
    });
  });

  describe('MERCHANT edit receiver', () => {
    it('allows the owner while PENDING', () => {
      expect(can(merchant1, { kind: 'editReceiver' }, parcel())).toBe(true);
    });

    it('rejects another merchant', () => {
      expect(can(merchant2, { kind: 'editReceiver' }, parcel())).toBe(false);
    });

    it('rejects the owner after PENDING', () => {
      for (const status of [
        'APPROVED',
        'ASSIGNED',
        'PICKED_UP',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'FAILED',
        'RETURNED',
        'CANCELLED',
      ] as const) {
        expect(can(merchant1, { kind: 'editReceiver' }, parcel({ status }))).toBe(false);
      }
    });

    it('rejects admins and riders', () => {
      expect(can(admin, { kind: 'editReceiver' }, parcel())).toBe(false);
      expect(can(rider1, { kind: 'editReceiver' }, parcel())).toBe(false);
    });
  });

  describe('MERCHANT cancel', () => {
    it('allows the owner while PENDING', () => {
      expect(can(merchant1, { kind: 'cancel' }, parcel())).toBe(true);
    });

    it('rejects another merchant and non-pending parcels', () => {
      expect(can(merchant2, { kind: 'cancel' }, parcel())).toBe(false);
      expect(can(merchant1, { kind: 'cancel' }, parcel({ status: 'APPROVED' }))).toBe(false);
      expect(can(merchant1, { kind: 'cancel' }, parcel({ status: 'ASSIGNED' }))).toBe(false);
      expect(can(merchant1, { kind: 'cancel' }, parcel({ status: 'PICKED_UP' }))).toBe(false);
    });

    it('rejects admins and riders', () => {
      expect(can(admin, { kind: 'cancel' }, parcel())).toBe(false);
      expect(can(rider1, { kind: 'cancel' }, parcel())).toBe(false);
    });
  });

  describe('ADMIN approve', () => {
    it('allows an admin to approve a pending parcel', () => {
      expect(can(admin, { kind: 'approve' }, parcel())).toBe(true);
    });

    it('rejects parcels that are no longer pending', () => {
      for (const status of [
        'APPROVED',
        'ASSIGNED',
        'PICKED_UP',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'FAILED',
        'RETURNED',
        'CANCELLED',
      ] as const) {
        expect(can(admin, { kind: 'approve' }, parcel({ status }))).toBe(false);
      }
    });

    it('rejects merchants and riders', () => {
      expect(can(merchant1, { kind: 'approve' }, parcel())).toBe(false);
      expect(can(rider1, { kind: 'approve' }, parcel())).toBe(false);
    });
  });

  describe('RIDER changeStatus', () => {
    it('allows valid rider transitions after pick up', () => {
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'OUT_FOR_DELIVERY' },
          parcel({ status: 'PICKED_UP' }),
        ),
      ).toBe(true);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'DELIVERED' },
          parcel({ status: 'OUT_FOR_DELIVERY' }),
        ),
      ).toBe(true);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'FAILED' },
          parcel({ status: 'OUT_FOR_DELIVERY' }),
        ),
      ).toBe(true);
    });

    it('exposes no generic transition out of ASSIGNED', () => {
      for (const target of [
        'PICKED_UP',
        'APPROVED',
        'CANCELLED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'FAILED',
      ] as const) {
        expect(
          can(rider1, { kind: 'changeStatus', target }, parcel({ status: 'ASSIGNED' })),
        ).toBe(false);
      }
    });

    it('rejects APPROVED -> PICKED_UP for riders (accept is explicit)', () => {
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'PICKED_UP' },
          parcel({ status: 'APPROVED' }),
        ),
      ).toBe(false);
    });

    it('only accepts rider requestable target statuses', () => {
      for (const target of [
        'PENDING',
        'APPROVED',
        'ASSIGNED',
        'PICKED_UP',
        'RETURNED',
        'CANCELLED',
      ] as const) {
        for (const status of [
          'APPROVED',
          'ASSIGNED',
          'PICKED_UP',
          'OUT_FOR_DELIVERY',
        ] as const) {
          expect(can(rider1, { kind: 'changeStatus', target }, parcel({ status }))).toBe(
            false,
          );
        }
      }
    });

    it('rejects FAILED -> OUT_FOR_DELIVERY for riders (scheduler only)', () => {
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'OUT_FOR_DELIVERY' },
          parcel({ status: 'FAILED' }),
        ),
      ).toBe(false);
    });

    it('rejects every rider path out of FAILED', () => {
      for (const target of [
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'RETURNED',
        'PICKED_UP',
        'ASSIGNED',
      ] as const) {
        expect(
          can(rider1, { kind: 'changeStatus', target }, parcel({ status: 'FAILED' })),
        ).toBe(false);
      }
    });

    it('rejects RETURNED and CANCELLED as rider requests', () => {
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'RETURNED' },
          parcel({ status: 'FAILED' }),
        ),
      ).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'CANCELLED' },
          parcel({ status: 'PENDING' }),
        ),
      ).toBe(false);
    });

    it('rejects invalid transitions', () => {
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'PICKED_UP' },
          parcel({ status: 'PENDING' }),
        ),
      ).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'DELIVERED' },
          parcel({ status: 'PENDING' }),
        ),
      ).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'PICKED_UP' },
          parcel({ status: 'PICKED_UP' }),
        ),
      ).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'FAILED' },
          parcel({ status: 'PICKED_UP' }),
        ),
      ).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'DELIVERED' },
          parcel({ status: 'PICKED_UP' }),
        ),
      ).toBe(false);
    });

    it('rejects unassigned riders, other roles and final statuses', () => {
      expect(can(rider2, { kind: 'changeStatus', target: 'PICKED_UP' }, parcel())).toBe(
        false,
      );
      expect(
        can(merchant1, { kind: 'changeStatus', target: 'PICKED_UP' }, parcel()),
      ).toBe(false);
      expect(
        can(admin, { kind: 'changeStatus', target: 'PICKED_UP' }, parcel()),
      ).toBe(false);
      expect(
        can(
          rider1,
          { kind: 'changeStatus', target: 'RETURNED' },
          parcel({ status: 'DELIVERED' }),
        ),
      ).toBe(false);
    });
  });

  describe('ADMIN assign', () => {
    it('allows a rider in the same zone on an approved parcel', () => {
      expect(
        can(
          admin,
          { kind: 'assign', rider: riderCandidate },
          parcel({ status: 'APPROVED' }),
        ),
      ).toBe(true);
    });

    it('rejects reassignment while an offer is pending', () => {
      expect(
        can(
          admin,
          { kind: 'assign', rider: riderCandidate },
          parcel({ status: 'ASSIGNED' }),
        ),
      ).toBe(false);
      expect(
        can(
          admin,
          { kind: 'assign', rider: riderCandidate },
          parcel({ status: 'PICKED_UP' }),
        ),
      ).toBe(false);
    });

    it('rejects a pending parcel', () => {
      expect(
        can(admin, { kind: 'assign', rider: riderCandidate }, parcel({ status: 'PENDING' })),
      ).toBe(false);
    });

    it('allows a rider from another zone on an approved parcel', () => {
      expect(
        can(
          admin,
          { kind: 'assign', rider: otherZoneRider },
          parcel({ status: 'APPROVED' }),
        ),
      ).toBe(true);
      expect(
        can(
          admin,
          { kind: 'assign', rider: otherZoneRider },
          parcel({ status: 'ASSIGNED' }),
        ),
      ).toBe(false);
    });

    it('allows a rider with no zone', () => {
      expect(
        can(
          admin,
          { kind: 'assign', rider: { id: 'rider-3', role: 'RIDER', zoneId: null } },
          parcel({ status: 'APPROVED' }),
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
          { kind: 'assign', rider: { id: 'admin-1', role: 'ADMIN', zoneId: 'zone-1' } },
          parcel({ status: 'APPROVED' }),
        ),
      ).toBe(false);
    });

    it('rejects final parcels and cancelled parcels', () => {
      for (const status of ['DELIVERED', 'RETURNED', 'CANCELLED'] as const) {
        expect(
          can(admin, { kind: 'assign', rider: riderCandidate }, parcel({ status })),
        ).toBe(false);
      }
    });

    it('rejects non-admin actors', () => {
      expect(
        can(merchant1, { kind: 'assign', rider: riderCandidate }, parcel({ status: 'APPROVED' })),
      ).toBe(false);
      expect(
        can(rider1, { kind: 'assign', rider: riderCandidate }, parcel({ status: 'APPROVED' })),
      ).toBe(false);
    });
  });

  describe('final parcels cannot change', () => {
    it.each(['DELIVERED', 'RETURNED', 'CANCELLED'] as const)(
      'blocks every mutating action when %s',
      (status) => {
        const finalParcel = parcel({ status });
        expect(can(merchant1, { kind: 'editReceiver' }, finalParcel)).toBe(false);
        expect(can(merchant1, { kind: 'cancel' }, finalParcel)).toBe(false);
        expect(can(rider1, { kind: 'changeStatus', target: 'OUT_FOR_DELIVERY' }, finalParcel)).toBe(
          false,
        );
        expect(can(admin, { kind: 'assign', rider: riderCandidate }, finalParcel)).toBe(false);
        expect(can(admin, { kind: 'approve' }, finalParcel)).toBe(false);
      },
    );
  });

  describe('scopeFor', () => {
    it('does not scope ADMIN', () => {
      expect(scopeFor(admin)).toBeUndefined();
    });

    it('scopes MERCHANT by merchantId', () => {
      const sql = db.select().from(parcels).where(scopeFor(merchant1)).toSQL();
      expect(sql.sql).toContain('"parcels"."merchant_id"');
      expect(sql.params).toContain('merchant-1');
    });

    it('scopes RIDER by riderId', () => {
      const sql = db.select().from(parcels).where(scopeFor(rider1)).toSQL();
      expect(sql.sql).toContain('"parcels"."rider_id"');
      expect(sql.params).toContain('rider-1');
    });
  });
});
