'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api, errorMessage } from '@/lib/api';
import { isTerminal, parcelTrackingNo, statusMeta } from '@/lib/status';
import type { Parcel, User } from '@/lib/types';

/** `api.assignParcel` returns `unknown`; trust only a parcel-shaped payload. */
function asAssignedParcel(value: unknown, fallback: Parcel, rider: User): Parcel {
  if (value && typeof value === 'object') {
    const candidate = value as Partial<Parcel>;
    if (typeof candidate.id === 'string' && typeof candidate.status === 'string') {
      return candidate as Parcel;
    }
  }

  return {
    ...fallback,
    status: 'ASSIGNED',
    riderId: rider.id,
    rider: { id: rider.id, name: rider.name, email: rider.email },
  };
}

export function AssignRider({
  parcel,
  riders,
  ridersLoading,
  ridersError,
  onAssigned,
}: {
  parcel: Parcel;
  riders: User[];
  ridersLoading?: boolean;
  ridersError?: string | null;
  onAssigned: (parcel: Parcel, rider: User) => void;
}) {
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justAssigned, setJustAssigned] = useState(false);
  const confirmTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
    },
    [],
  );

  const parcelZoneId = parcel.zoneId ?? parcel.zone?.id ?? null;
  const zoneRiders = riders.filter(
    (rider) => rider.role === 'RIDER' && rider.zoneId && rider.zoneId === parcelZoneId,
  );
  const currentRider =
    riders.find((rider) => rider.id === parcel.riderId) ?? parcel.rider ?? null;

  const waitingForRider = parcel.status === 'ASSIGNED';
  const canAssign = parcel.status === 'APPROVED' || waitingForRider;
  const riderName = currentRider?.name ?? 'Unassigned';

  // PENDING needs an approval first; accepted or closed parcels are locked.
  if (!canAssign) {
    const lockedLabel = isTerminal(parcel.status)
      ? 'Assignment locked'
      : parcel.status === 'PENDING'
        ? 'Approve first'
        : statusMeta(parcel.status).label;

    return (
      <div className="text-left">
        <p className="text-[12px] font-medium text-ink">{riderName}</p>
        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          {lockedLabel}
        </p>
      </div>
    );
  }

  if (ridersLoading) {
    return (
      <p className="max-w-[180px] text-left font-mono text-[9px] uppercase leading-relaxed tracking-[0.06em] text-ink-muted">
        Loading roster…
      </p>
    );
  }

  if (ridersError) {
    return (
      <p className="max-w-[180px] text-left font-mono text-[9px] uppercase leading-relaxed tracking-[0.06em] text-destructive">
        Rider list unavailable
      </p>
    );
  }

  if (zoneRiders.length === 0) {
    return (
      <div className="text-left">
        <p className="text-[12px] font-medium text-ink">
          {waitingForRider ? `Waiting for rider: ${riderName}` : riderName}
        </p>
        <p className="mt-0.5 max-w-[170px] text-[10px] leading-snug text-ink-muted">
          No riders rostered in this zone.
        </p>
      </div>
    );
  }

  async function assign() {
    if (!selected || busy) return;
    const rider = zoneRiders.find((item) => item.id === selected);
    if (!rider) return;

    setBusy(true);
    setError(null);
    try {
      const result = await api.assignParcel(parcel.id, rider.id);
      onAssigned(asAssignedParcel(result, parcel, rider), rider);
      setSelected('');
      setJustAssigned(true);
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
      confirmTimer.current = window.setTimeout(() => setJustAssigned(false), 2400);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-[240px] text-left">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-medium text-ink">
          {waitingForRider
            ? `Waiting for rider: ${riderName}`
            : currentRider
              ? currentRider.name
              : 'Choose rider'}
        </p>
        {justAssigned && (
          <span className="inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.08em] text-delivery-dark">
            <Check className="h-3 w-3" />
            Offer sent
          </span>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <Select value={selected || undefined} onValueChange={setSelected} disabled={busy}>
          <SelectTrigger
            className="h-8 min-w-0 flex-1 px-2 text-[11px]"
            aria-label={`Assign a rider to waybill ${parcelTrackingNo(parcel)}`}
          >
            <SelectValue placeholder={waitingForRider ? 'Choose new rider' : 'Choose rider'} />
          </SelectTrigger>
          <SelectContent>
            {zoneRiders.map((rider) => (
              <SelectItem key={rider.id} value={rider.id}>
                {rider.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          size="xs"
          variant={selected ? 'default' : 'outline'}
          onClick={() => void assign()}
          disabled={!selected || busy}
          aria-label={`Confirm rider assignment for ${parcelTrackingNo(parcel)}`}
        >
          {busy ? <Loader2 className="animate-spin" /> : waitingForRider ? 'Reassign' : 'Assign'}
        </Button>
      </div>
      {waitingForRider && (
        <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-muted">
          Offer times out after 15 min
        </p>
      )}
      {error && (
        <p className="mt-1.5 text-[10px] leading-snug text-destructive" aria-live="polite">
          {error}
        </p>
      )}
    </div>
  );
}
