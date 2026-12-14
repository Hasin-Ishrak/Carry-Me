export const ROLES = ['ADMIN', 'MERCHANT', 'RIDER'] as const;
export type Role = (typeof ROLES)[number];

export const PARCEL_STATUSES = [
  'PENDING',
  'APPROVED',
  'ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'FAILED',
  'RETURNED',
  'CANCELLED',
] as const;
export type ParcelStatus = (typeof PARCEL_STATUSES)[number];

export const FINAL_STATUSES: readonly ParcelStatus[] = [
  'DELIVERED',
  'RETURNED',
  'CANCELLED',
];

export const TRANSITIONS: Record<ParcelStatus, readonly ParcelStatus[]> = {
  PENDING: ['APPROVED', 'CANCELLED'],
  APPROVED: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'APPROVED', 'CANCELLED'],
  PICKED_UP: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  FAILED: ['OUT_FOR_DELIVERY', 'RETURNED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

/** Statuses a rider may request. PICKED_UP comes from accepting an assignment. */
export const RIDER_REQUESTABLE_STATUSES: readonly ParcelStatus[] = [
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'FAILED',
];

/** Rider-visible transitions. FAILED deliberately has no rider path back out. */
const RIDER_TRANSITIONS: Record<ParcelStatus, readonly ParcelStatus[]> = {
  PENDING: [],
  APPROVED: [],
  ASSIGNED: [],
  PICKED_UP: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  FAILED: [],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export const ASSIGNMENT_DECLINE_REASONS = [
  'TOO_MANY_PARCELS',
  'OUTSIDE_ROUTE',
  'OFF_DUTY',
  'OTHER',
] as const;
export type AssignmentDeclineReason = (typeof ASSIGNMENT_DECLINE_REASONS)[number];

export function isFinalStatus(status: ParcelStatus): boolean {
  return FINAL_STATUSES.includes(status);
}

export function canTransition(from: ParcelStatus, to: ParcelStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function canRiderTransition(from: ParcelStatus, to: ParcelStatus): boolean {
  return (
    RIDER_REQUESTABLE_STATUSES.includes(to) && RIDER_TRANSITIONS[from].includes(to)
  );
}

export type ParcelSource = 'rider' | 'merchant' | 'admin' | 'scheduler' | 'system';

export type PaymentType = 'COD' | 'PREPAID';

export const ATTACHMENT_KINDS = ['INVOICE', 'NOTE'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const ATTACHMENT_STATUSES = ['QUEUED', 'READY', 'FAILED'] as const;
export type AttachmentStatus = (typeof ATTACHMENT_STATUSES)[number];

export const FAILURE_REASON_CODES = [
  'RECEIVER_UNAVAILABLE',
  'WRONG_ADDRESS',
  'REFUSED',
  'PAYMENT_ISSUE',
  'OTHER',
] as const;
export type FailureReason = (typeof FAILURE_REASON_CODES)[number];

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  zoneId: string | null;
}

export const EXPORT_LIMIT_PER_DAY = 3;
export const EXPORT_WINDOW_HOURS = 24;
