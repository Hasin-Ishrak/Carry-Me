'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Check, Clock3, Loader2, MapPin, Phone, X } from 'lucide-react';

import { DeclineDialog, type DeclineResult } from '@/components/rider/decline-dialog';
import { TrackingLink } from '@/components/tracking-link';
import { Button } from '@/components/ui/button';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { formatMoney } from '@/lib/format';
import {
  collectibleAmount,
  parcelTrackingNo,
  parcelZoneName,
  paymentTypeOf,
} from '@/lib/status';
import type { Parcel, Zone } from '@/lib/types';

function offeredAgo(parcel: Parcel): string {
  const anchor = parcel.updatedAt ?? parcel.createdAt;
  const time = anchor ? new Date(anchor).getTime() : NaN;
  if (!Number.isFinite(time)) return 'just now';
  const minutes = Math.floor(Math.max(Date.now() - time, 0) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

export function AssignmentOffers({
  offers,
  busyId,
  zones,
  riderZoneId,
  onAccept,
  onDecline,
}: {
  offers: Parcel[];
  busyId: string | null;
  zones?: Zone[];
  /** Zone of the signed-in rider; offers outside it get a cross-zone note. */
  riderZoneId?: string | null;
  onAccept: (parcel: Parcel) => void;
  /** Resolves true when the decline reached dispatch, so the dialog can close. */
  onDecline: (parcel: Parcel, result: DeclineResult) => Promise<boolean>;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [target, setTarget] = useState<Parcel | null>(null);
  const offerKey = offers.map((parcel) => parcel.id).join('|');
  const targetBusy = target ? busyId === target.id : false;
  const riderZoneName = riderZoneId
    ? (zones?.find((zone) => zone.id === riderZoneId)?.name ?? null)
    : null;

  useEffect(() => {
    if (target && !offers.some((parcel) => parcel.id === target.id)) {
      setTarget(null);
    }
  }, [offers, target]);

  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    const cards = node.querySelectorAll('[data-offer-card]');
    if (reduced) {
      gsap.set(cards, { clearProps: 'opacity,transform' });
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.32, stagger: 0.05, ease: 'power2.out' },
      );
    }, node);
    return () => ctx.revert();
  }, [reduced, offerKey]);

  if (offers.length === 0) return null;

  return (
    <section aria-labelledby="assignment-offers-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-signal-dark">Dispatch offers</p>
          <h2
            id="assignment-offers-heading"
            className="mt-1 font-display text-xl font-semibold tracking-tight text-ink"
          >
            Action needed
          </h2>
          <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-ink-muted">
            Accept a stop to start the pickup, or decline to send it back to the dispatch desk.
          </p>
        </div>
        <span className="border border-signal/30 bg-signal-soft px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-signal-dark">
          {offers.length} {offers.length === 1 ? 'offer' : 'offers'}
        </span>
      </div>

      <div ref={listRef} className="mt-4 grid gap-3 lg:grid-cols-2">
        {offers.map((parcel) => {
          const busy = busyId === parcel.id;
          const prepaid = paymentTypeOf(parcel) === 'PREPAID';
          const parcelZoneId = parcel.zoneId ?? parcel.zone?.id ?? null;
          const crossZone = Boolean(
            parcelZoneId && riderZoneId && parcelZoneId !== riderZoneId,
          );
          return (
            <article
              key={parcel.id}
              data-offer-card
              aria-label={`Assignment offer for waybill ${parcelTrackingNo(parcel)}`}
              className="relative overflow-hidden rounded-sm border border-ink/10 border-l-4 border-l-signal bg-white p-4 shadow-desk sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="eyebrow text-signal-dark">New assignment</p>
                  <div className="mt-1 text-sm font-semibold">
                    <TrackingLink parcel={parcel} />
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-ink-muted">
                  <Clock3 aria-hidden="true" className="h-3 w-3" />
                  Offered {offeredAgo(parcel)}
                </span>
              </div>

              <dl className="mt-4 grid gap-x-4 gap-y-2.5 text-[12px] sm:grid-cols-2">
                <div className="min-w-0 sm:col-span-2">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
                    Receiver
                  </dt>
                  <dd className="mt-0.5">
                    <p className="truncate font-medium text-ink">{parcel.receiverName}</p>
                    <p className="mt-0.5 flex items-start gap-1 leading-snug text-ink-muted">
                      <MapPin aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="line-clamp-2">{parcel.receiverAddress}</span>
                    </p>
                    {parcel.receiverPhone && (
                      <a
                        href={`tel:${parcel.receiverPhone}`}
                        className="mt-1 inline-flex items-center gap-1 rounded-sm font-mono text-[10px] text-route hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route"
                      >
                        <Phone aria-hidden="true" className="h-3 w-3" />
                        {parcel.receiverPhone}
                      </a>
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
                    Zone
                  </dt>
                  <dd className="mt-0.5 text-ink">
                    {parcelZoneName(parcel, zones)}
                    {riderZoneName && (
                      <span className="mt-0.5 block text-[10px] leading-snug text-ink-muted">
                        Your zone: {riderZoneName}
                      </span>
                    )}
                  </dd>
                  {crossZone && (
                    <p className="mt-1 text-[11px] leading-snug text-signal-dark">
                      Cross-zone assignment — confirm with dispatch.
                    </p>
                  )}
                </div>
                <div>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
                    Collect
                  </dt>
                  <dd className="mt-0.5">
                    {prepaid ? (
                      <>
                        <span className="font-semibold text-delivery-dark">Prepaid</span>
                        <span className="ml-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
                          No collection
                        </span>
                      </>
                    ) : (
                      <span className="font-mono tabular-nums text-ink">
                        {formatMoney(collectibleAmount(parcel))}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-dashed border-ink/10 pt-3">
                <Button
                  variant="signal"
                  size="lg"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => onAccept(parcel)}
                  aria-label={`Accept assignment ${parcelTrackingNo(parcel)}`}
                >
                  {busy ? <Loader2 className="animate-spin" /> : <Check />}
                  {busy ? 'Accepting…' : 'Accept'}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => setTarget(parcel)}
                  aria-label={`Decline assignment ${parcelTrackingNo(parcel)}`}
                >
                  <X />
                  Decline
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <DeclineDialog
        parcel={target}
        open={Boolean(target)}
        busy={targetBusy}
        onOpenChange={(open) => {
          if (!open && !targetBusy) setTarget(null);
        }}
        onConfirm={(result) => {
          if (!target) return;
          void onDecline(target, result).then((ok) => {
            if (ok) setTarget(null);
          });
        }}
      />
    </section>
  );
}
