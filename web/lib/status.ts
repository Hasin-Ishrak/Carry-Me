import type { Parcel, ParcelStatus, Zone } from './types';

export interface StatusMeta {
  label: string;
  description: string;
  tone: 'pending' | 'route' | 'signal' | 'delivery' | 'failed' | 'muted';
  badge: string;
  dot: string;
}

export const STATUS_META: Record<ParcelStatus, StatusMeta> = {
  PENDING: {
    label: 'Pending',
    description: 'Booked and waiting for release to the zone.',
    tone: 'pending',
    badge: 'border-ink/20 bg-white text-ink',
    dot: 'bg-ink',
  },
  PICKED_UP: {
    label: 'Picked up',
    description: 'Collected from the merchant and checked in.',
    tone: 'route',
    badge: 'border-route/25 bg-route-soft text-route-dark',
    dot: 'bg-route',
  },
  OUT_FOR_DELIVERY: {
    label: 'Out for delivery',
    description: 'The parcel is moving on the last mile.',
    tone: 'signal',
    badge: 'border-signal/30 bg-signal-soft text-signal-dark',
    dot: 'bg-signal',
  },
  DELIVERED: {
    label: 'Delivered',
    description: 'Handed over at the delivery address.',
    tone: 'delivery',
    badge: 'border-delivery/30 bg-delivery-soft text-delivery-dark',
    dot: 'bg-delivery',
  },
  FAILED: {
    label: 'Failed attempt',
    description: 'A delivery attempt could not be completed.',
    tone: 'failed',
    badge: 'border-signal/40 bg-signal-soft text-signal-dark',
    dot: 'bg-signal',
  },
  RETURNED: {
    label: 'Returned',
    description: 'On its way back to the merchant.',
    tone: 'muted',
    badge: 'border-ink/15 bg-fog-deep text-ink-muted',
    dot: 'bg-ink-muted',
  },
  CANCELLED: {
    label: 'Cancelled',
    description: 'Cancelled before dispatch.',
    tone: 'muted',
    badge: 'border-ink/15 bg-transparent text-ink-muted',
    dot: 'bg-ink/30',
  },
};

export const ALL_STATUSES: ParcelStatus[] = [
  'PENDING',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'FAILED',
  'RETURNED',
  'CANCELLED',
];

export const TERMINAL_STATUSES: ParcelStatus[] = [
  'DELIVERED',
  'RETURNED',
  'CANCELLED',
];

// CONCEPT: Rider transitions are a one-way route; FAILED hands back to dispatch and never re-enters the last mile.
export const RIDER_TRANSITIONS: Record<ParcelStatus, ParcelStatus[]> = {
  PENDING: ['PICKED_UP'],
  PICKED_UP: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  FAILED: [],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export const RIDER_ACTION_LABEL: Record<string, string> = {
  PICKED_UP: 'Mark picked up',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Mark delivered',
  FAILED: 'Report failed attempt',
};

export const RIDER_NOTE_ACTIONS: ParcelStatus[] = ['FAILED'];

export function statusMeta(status: ParcelStatus | string | undefined): StatusMeta {
  if (status && status in STATUS_META) {
    return STATUS_META[status as ParcelStatus];
  }
  return {
    label: typeof status === 'string' ? status.replaceAll('_', ' ') : 'Unknown',
    description: 'Status information is not available.',
    tone: 'muted',
    badge: 'border-ink/15 bg-fog-deep text-ink-muted',
    dot: 'bg-ink/30',
  };
}

export function isTerminal(status: ParcelStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function parcelTrackingNo(parcel: Pick<Parcel, 'trackingNo' | 'id'>): string {
  return parcel.trackingNo?.trim() || parcel.id;
}

export function parcelZoneName(parcel: Parcel, zones: Zone[] = []): string {
  if (parcel.zone?.name) return parcel.zone.name;
  const match = zones.find((zone) => zone.id === parcel.zoneId);
  return match?.name ?? '\u2014';
}

export function parcelRiderName(parcel: Parcel, riders: { id: string; name: string }[] = []): string {
  if (parcel.rider?.name) return parcel.rider.name;
  const match = riders.find((rider) => rider.id === parcel.riderId);
  return match?.name ?? 'Unassigned';
}

// CONCEPT: Cron owns the delayed flag; the UI reads it instead of inventing its own threshold.
export function isDelayed(parcel: Parcel): boolean {
  return !isTerminal(parcel.status) && parcel.isDelayed === true;
}

export function delayedFor(parcel: Parcel, now = Date.now()): number {
  const anchor = parcel.updatedAt ?? parcel.createdAt;
  const time = anchor ? new Date(anchor).getTime() : NaN;
  return Number.isFinite(time) ? Math.max(now - time, 0) : 0;
}
