'use client';

import { useState } from 'react';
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
import { isTerminal, parcelTrackingNo } from '@/lib/status';
import type { Parcel, User } from '@/lib/types';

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

  const parcelZoneId = parcel.zoneId ?? parcel.zone?.id ?? null;
  const zoneRiders = riders.filter(
    (rider) => rider.role === 'RIDER' && rider.zoneId && rider.zoneId === parcelZoneId,
  );
  const currentRider =
    riders.find((rider) => rider.id === parcel.riderId) ?? parcel.rider ?? null;

  if (isTerminal(parcel.status)) {
    return (
      <div className="text-left">
        <p className="text-[12px] font-medium text-ink">
          {currentRider?.name ?? 'Unassigned'}
        </p>
        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          Assignment locked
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
          {currentRider?.name ?? 'Unassigned'}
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
      await api.assignParcel(parcel.id, rider.id);
      onAssigned(parcel, rider);
      setSelected('');
      setJustAssigned(true);
      window.setTimeout(() => setJustAssigned(false), 2400);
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
          {currentRider?.name ?? 'Unassigned'}
        </p>
        {justAssigned && (
          <span className="inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.08em] text-delivery-dark">
            <Check className="h-3 w-3" />
            Set
          </span>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <Select value={selected || undefined} onValueChange={setSelected} disabled={busy}>
          <SelectTrigger
            className="h-8 min-w-0 flex-1 px-2 text-[11px]"
            aria-label={`Assign a rider to waybill ${parcelTrackingNo(parcel)}`}
          >
            <SelectValue placeholder={currentRider ? 'Reassign' : 'Choose rider'} />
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
          {busy ? <Loader2 className="animate-spin" /> : 'Assign'}
        </Button>
      </div>
      {error && (
        <p className="mt-1.5 text-[10px] leading-snug text-destructive" aria-live="polite">
          {error}
        </p>
      )}
    </div>
  );
}
