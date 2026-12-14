'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api, errorMessage } from '@/lib/api';
import { parcelTrackingNo, statusMeta } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { Parcel, User, Zone } from '@/lib/types';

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

interface RiderGroup {
  zoneId: string | null;
  zoneName: string;
  matches: boolean;
  riders: User[];
}

export function AssignRiderDialog({
  parcel,
  open,
  riders,
  zones,
  onOpenChange,
  onAssigned,
}: {
  parcel: Parcel | null;
  open: boolean;
  riders: User[];
  zones: Zone[];
  onOpenChange: (open: boolean) => void;
  onAssigned: (parcel: Parcel, rider: User) => void;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    setSelectedId('');
    setError(null);
    setBusy(false);
  }, [open]);

  const zoneNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const zone of zones) map.set(zone.id, zone.name);
    return map;
  }, [zones]);

  const parcelZoneId = parcel ? parcel.zoneId ?? parcel.zone?.id ?? null : null;
  const parcelZoneName =
    parcel?.zone?.name ??
    (parcelZoneId ? zoneNames.get(parcelZoneId) : null) ??
    'an unlisted zone';

  // Same-zone riders first, then every other zone alphabetically.
  const groups = useMemo<RiderGroup[]>(() => {
    const buckets = new Map<string | null, User[]>();
    for (const rider of riders) {
      const key = rider.zoneId ?? null;
      const list = buckets.get(key);
      if (list) list.push(rider);
      else buckets.set(key, [rider]);
    }

    return [...buckets.entries()]
      .map(([zoneId, list]) => ({
        zoneId,
        zoneName: (zoneId ? zoneNames.get(zoneId) : null) ?? 'No zone',
        matches: zoneId !== null && zoneId === parcelZoneId,
        riders: [...list].sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort(
        (a, b) =>
          Number(b.matches) - Number(a.matches) || a.zoneName.localeCompare(b.zoneName),
      );
  }, [riders, zoneNames, parcelZoneId]);

  const selectedRider = riders.find((rider) => rider.id === selectedId) ?? null;
  const selectedZoneName = selectedRider
    ? selectedRider.zoneName ?? zoneNames.get(selectedRider.zoneId ?? '') ?? 'an unlisted zone'
    : '';
  const crossZone = Boolean(
    selectedRider && (selectedRider.zoneId ?? null) !== parcelZoneId,
  );

  const currentRider =
    parcel?.rider ?? riders.find((rider) => rider.id === parcel?.riderId) ?? null;
  const reassigning = parcel?.status === 'ASSIGNED';

  if (!parcel) return null;

  async function confirm() {
    if (!parcel || !selectedRider || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.assignParcel(parcel.id, selectedRider.id);
      onAssigned(asAssignedParcel(result, parcel, selectedRider), selectedRider);
      onOpenChange(false);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Keep the dialog open while the offer is in flight.
        if (!next && busy) return;
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{reassigning ? 'Reassign this parcel' : 'Assign a rider'}</DialogTitle>
          <DialogDescription>
            {`Waybill ${parcelTrackingNo(parcel)} · ${parcel.receiverName} · ${parcelZoneName} · ${statusMeta(parcel.status).label}. Riders in the parcel zone are listed first; a rider from another zone needs an extra confirmation.`}
          </DialogDescription>
        </DialogHeader>

        {reassigning && (
          <div className="mt-4 border-l-2 border-route bg-route-soft/60 px-3 py-2">
            <p className="text-[11px] leading-relaxed text-ink">
              {currentRider
                ? `Currently offered to ${currentRider.name}. Sending a new offer replaces it.`
                : 'An offer is already out. Sending a new offer replaces it.'}
            </p>
          </div>
        )}

        <div className="mt-4">
          {riders.length === 0 ? (
            <p className="border border-ink/10 bg-white px-3 py-4 text-center text-[12px] text-ink-muted">
              No riders available
            </p>
          ) : (
            <div className="space-y-4" role="radiogroup" aria-label="Rider roster">
              {groups.map((group) => (
                <div key={group.zoneId ?? 'no-zone'}>
                  <p className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                    {group.matches ? 'Matches parcel zone' : 'Other zone'} · {group.zoneName}
                  </p>
                  <div className="space-y-1.5">
                    {group.riders.map((rider) => {
                      const isSelected = rider.id === selectedId;
                      return (
                        <button
                          key={rider.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setSelectedId(rider.id)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route',
                            isSelected
                              ? 'border-route bg-route/[0.06]'
                              : 'border-ink/12 bg-white hover:border-ink/30',
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-medium text-ink">
                              {rider.name}
                            </span>
                            <span className="mt-0.5 block truncate font-mono text-[10px] text-ink-muted">
                              {rider.email ?? 'No email'}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
                              {rider.zoneName ?? zoneNames.get(rider.zoneId ?? '') ?? 'No zone'}
                            </span>
                            <span
                              className={cn(
                                'flex h-4 w-4 items-center justify-center rounded-full border',
                                isSelected
                                  ? 'border-route bg-route text-white'
                                  : 'border-ink/25',
                              )}
                            >
                              {isSelected && <Check className="h-3 w-3" />}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {crossZone && selectedRider && (
          <div className="mt-4 flex items-start gap-2 border-l-2 border-signal bg-signal-soft/50 px-3 py-2">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal-dark" />
            <p className="text-[11px] leading-relaxed text-ink">
              {`${selectedRider.name} is in ${selectedZoneName}. This parcel is ${parcelZoneName}. Assign anyway?`}
            </p>
          </div>
        )}

        {error && (
          <p className="mt-4 text-[11px] leading-relaxed text-destructive" aria-live="polite">
            {error}
          </p>
        )}

        <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
          Offer times out after 15 min
        </p>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant={crossZone ? 'signal' : 'default'}
            onClick={() => void confirm()}
            disabled={!selectedRider || busy}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Check />}
            {crossZone ? 'Assign anyway' : 'Send offer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
