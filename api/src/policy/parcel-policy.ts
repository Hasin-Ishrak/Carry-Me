import { eq, type SQL } from 'drizzle-orm';

import type { AuthUser, ParcelStatus, Role } from '../common/domain';
import {
  canRiderTransition,
  isFinalStatus,
} from '../common/domain';
import { parcels } from '../db/schema';

export type PolicyUser = Pick<AuthUser, 'id' | 'role'>;

export interface PolicyParcel {
  id: string;
  merchantId: string;
  riderId: string | null;
  zoneId: string;
  status: ParcelStatus;
}

export interface RiderCandidate {
  id: string;
  role: Role;
  zoneId: string | null;
}

export type ParcelAction =
  | { kind: 'read' }
  | { kind: 'editReceiver' }
  | { kind: 'cancel' }
  | { kind: 'approve' }
  | { kind: 'assign'; rider: RiderCandidate }
  | { kind: 'changeStatus'; target: ParcelStatus };

// CONCEPT: ABAC - hand-written attribute checks. No policy library.
export function can(
  user: PolicyUser,
  action: ParcelAction,
  parcel: PolicyParcel,
): boolean {
  const isAdmin = user.role === 'ADMIN';
  const isMerchant = user.role === 'MERCHANT';
  const isRider = user.role === 'RIDER';
  const ownsParcel = isMerchant && parcel.merchantId === user.id;
  const assignedToRider = isRider && parcel.riderId === user.id;

  if (action.kind === 'read') {
    return isAdmin || ownsParcel || assignedToRider;
  }

  // Nobody may change a final parcel, no matter the role.
  if (isFinalStatus(parcel.status)) return false;

  switch (action.kind) {
    case 'editReceiver':
      return ownsParcel && parcel.status === 'PENDING';

    case 'cancel':
      return ownsParcel && parcel.status === 'PENDING';

    case 'approve':
      return isAdmin && parcel.status === 'PENDING';

    case 'assign':
      // Dispatch may cross zone boundaries; the UI warns and the event note
      // records it. Same zone is the recommended default, not a hard rule.
      return (
        isAdmin &&
        (parcel.status === 'APPROVED' || parcel.status === 'ASSIGNED') &&
        action.rider.role === 'RIDER'
      );

    case 'changeStatus':
      return assignedToRider && canRiderTransition(parcel.status, action.target);

    default:
      return false;
  }
}

/** Undefined means unrestricted. Row filters are applied before policy checks. */
export function scopeFor(user: PolicyUser): SQL<unknown> | undefined {
  if (user.role === 'ADMIN') return undefined;
  if (user.role === 'MERCHANT') return eq(parcels.merchantId, user.id);
  return eq(parcels.riderId, user.id);
}
