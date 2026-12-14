'use client';

import { UserPlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { isTerminal, parcelTrackingNo, statusMeta } from '@/lib/status';
import type { Parcel, User } from '@/lib/types';

/**
 * Register cell for the rider assignment column. It only shows state and opens
 * the assign dialog; the dialog owns rider choice and the offer call.
 */
export function AssignmentCell({
  parcel,
  riders,
  ridersLoading,
  ridersError,
  onOpen,
}: {
  parcel: Parcel;
  riders: User[];
  ridersLoading?: boolean;
  ridersError?: string | null;
  onOpen: (parcel: Parcel) => void;
}) {
  const currentRider =
    riders.find((rider) => rider.id === parcel.riderId) ?? parcel.rider ?? null;
  const riderName = currentRider?.name ?? 'Unassigned';
  const rosterBlocked = Boolean(ridersError);
  const rosterLoading = Boolean(ridersLoading) && riders.length === 0;

  const assignButton = (label: string, variant: 'default' | 'outline' = 'outline') => (
    <Button
      type="button"
      size="xs"
      variant={variant}
      onClick={() => onOpen(parcel)}
      disabled={rosterBlocked || rosterLoading}
      aria-label={`${label} for waybill ${parcelTrackingNo(parcel)}`}
    >
      <UserPlus />
      {label}
    </Button>
  );

  if (parcel.status === 'PENDING') {
    return (
      <div className="text-left">
        <p className="truncate text-[12px] font-medium text-ink-muted">{riderName}</p>
        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          Approve first
        </p>
      </div>
    );
  }

  if (isTerminal(parcel.status)) {
    return (
      <div className="text-left">
        <p className="truncate text-[12px] font-medium text-ink-muted">{riderName}</p>
        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          Assignment locked
        </p>
      </div>
    );
  }

  if (parcel.status === 'ASSIGNED') {
    return (
      <div className="w-full max-w-[230px] text-left">
        <p className="truncate text-[12px] font-medium text-ink">
          Waiting for rider: {riderName}
        </p>
        <div className="mt-1.5">{assignButton('Reassign')}</div>
        {rosterBlocked && (
          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-destructive">
            Rider roster unavailable
          </p>
        )}
        {!rosterBlocked && rosterLoading && (
          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-muted">
            Loading roster…
          </p>
        )}
      </div>
    );
  }

  if (parcel.status === 'APPROVED') {
    return (
      <div className="w-full max-w-[230px] text-left">
        <p className="truncate text-[12px] font-medium text-ink">Awaiting rider</p>
        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          {currentRider ? `Offered to ${riderName}` : 'Approved · no offer sent'}
        </p>
        <div className="mt-1.5">{assignButton('Assign rider')}</div>
        {rosterBlocked && (
          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-destructive">
            Rider roster unavailable
          </p>
        )}
        {!rosterBlocked && rosterLoading && (
          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-muted">
            Loading roster…
          </p>
        )}
      </div>
    );
  }

  // Picked up, out for delivery, failed: the rider is locked in for this leg.
  return (
    <div className="text-left">
      <p className="truncate text-[12px] font-medium text-ink">{riderName}</p>
      <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
        {statusMeta(parcel.status).label}
      </p>
    </div>
  );
}
