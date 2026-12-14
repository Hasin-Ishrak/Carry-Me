'use client';

import { useCallback, useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { MapPin, PackageSearch, RefreshCw, ScanLine } from 'lucide-react';

import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { OrderTimeline } from '@/components/order-timeline';
import { ParcelJourney } from '@/components/parcel-journey';
import { SectionHeading } from '@/components/section-heading';
import { TrackingShare } from '@/components/share/tracking-share';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useApiResource } from '@/hooks/use-api-resource';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { failureReasonLabel, statusMeta } from '@/lib/status';
import type { TrackInfo } from '@/lib/types';
import { cn } from '@/lib/utils';

function Timeline({ data }: { data: TrackInfo }) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const events = [...(data.events ?? [])].sort((a, b) => {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });

  // Entrance stagger first, then settle the completed steps back into the page.
  // Reduced motion keeps the static fade only.
  useEffect(() => {
    const root = listRef.current;
    if (!root) return;

    const rows = root.querySelectorAll<HTMLElement>('[data-timeline-row]');
    if (rows.length === 0) return;

    if (reduced) {
      gsap.set(rows, { clearProps: 'opacity,transform' });
      return;
    }

    const older = Array.from(rows).slice(1);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        rows,
        { opacity: 0, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: 0.3,
          ease: 'power2.out',
          stagger: 0.04,
          clearProps: 'transform',
        },
      );
      if (older.length > 0) {
        gsap.to(older, { opacity: 0.55, duration: 0.35, delay: 0.45, ease: 'power2.out' });
      }
    }, root);

    return () => ctx.revert();
  }, [reduced, events.length]);

  if (events.length === 0) {
    return (
      <EmptyState
        compact
        icon={<ScanLine />}
        title="No scan events yet"
        description="The waybill is in the network and waiting for its first scan. Check back shortly."
      />
    );
  }

  return (
    <div className="border border-ink/10 bg-white shadow-desk">
      <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-3 sm:px-5">
        <p className="eyebrow text-[9px]">Scan timeline</p>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
          {events.length} {events.length === 1 ? 'event' : 'events'} / newest first
        </span>
      </div>
      <ol ref={listRef} className="px-4 py-5 sm:px-5">
        {events.map((event, index) => {
          const meta = statusMeta(event.status);
          const isLast = index === events.length - 1;
          const isOlder = index > 0;
          return (
            <li
              key={`${event.createdAt}-${event.status}-${index}`}
              data-timeline-row
              className={cn('relative flex gap-4 pb-6 last:pb-0', isOlder && 'opacity-60')}
            >
              <div className="relative flex w-4 shrink-0 flex-col items-center">
                <span
                  className={cn(
                    'mt-1 h-3 w-3 rounded-full ring-4 ring-white',
                    meta.dot,
                  )}
                />
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[-4px] top-[18px] w-px border-l border-dashed border-ink/20"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 pb-0.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <p
                    className={cn(
                      'text-[13px] font-semibold',
                      isOlder ? 'text-ink-muted' : 'text-ink',
                    )}
                  >
                    {meta.label}
                  </p>
                  {index === 0 && (
                    <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-route">
                      Latest
                    </span>
                  )}
                  <time
                    dateTime={event.createdAt}
                    className="font-mono text-[10px] text-ink-muted"
                  >
                    {formatDateTime(event.createdAt)}
                  </time>
                </div>
                {event.reasonCode && (
                  <p className="mt-1 text-[13px] font-medium leading-relaxed text-signal-dark">
                    {failureReasonLabel(event.reasonCode)}
                  </p>
                )}
                <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
                  {event.note?.trim() ? event.note : meta.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function LoadingState() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-7">
      <div>
        <Skeleton className="h-2.5 w-28" />
        <Skeleton className="mt-4 h-9 w-64" />
        <div className="mt-4 flex gap-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-6 w-24" />
        </div>
      </div>
      <Skeleton className="h-[330px] w-full bg-ink/20" />
      <div className="border border-ink/10 bg-white p-5">
        <Skeleton className="h-3 w-28" />
        <div className="mt-5 space-y-5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex gap-4">
              <Skeleton className="mt-1 h-3 w-3 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-36" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading waybill journey</span>
    </div>
  );
}

export function TrackView({ trackingNo }: { trackingNo: string }) {
  const loader = useCallback(() => api.track(trackingNo), [trackingNo]);
  const resource = useApiResource<TrackInfo | null>(loader, null);
  const notFound = resource.errorStatus === 404;
  const data = resource.data;

  if (resource.loading && !data) {
    return <LoadingState />;
  }

  if (notFound) {
    return (
      <div className="space-y-5">
        <div>
          <p className="eyebrow">Public tracking</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Track a parcel
          </h1>
        </div>
        <div className="border border-ink/10 bg-white p-6 shadow-desk sm:p-10">
          <div className="mx-auto max-w-md text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-ink/15 bg-fog text-ink-muted">
              <PackageSearch className="h-6 w-6" />
            </div>
            <p className="mt-4 font-display text-xl font-semibold text-ink">
              No waybill matches that number
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              We could not find{' '}
              <span className="break-all font-mono text-[12px] text-ink">{trackingNo}</span> in
              the network. Check the number on the waybill or contact the merchant who
              booked it.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={() => void resource.reload()}>
                <RefreshCw />
                Try again
              </Button>
            </div>
          </div>
        </div>
        <p className="text-center font-mono text-[9px] uppercase tracking-[0.16em] text-ink-muted">
          Public tracking shows status and scan notes only
        </p>
      </div>
    );
  }

  if (resource.error && !data) {
    return (
      <div className="space-y-5">
        <div>
          <p className="eyebrow">Public tracking</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Track a parcel
          </h1>
          <p className="mt-2 font-mono text-[12px] text-ink-muted">{trackingNo}</p>
        </div>
        <ErrorState
          title="Could not load this waybill"
          message={resource.error}
          onRetry={() => void resource.reload()}
        />
      </div>
    );
  }

  if (!data) {
    return <LoadingState />;
  }

  const meta = statusMeta(data.status);
  const latest = [...(data.events ?? [])].sort((a, b) => {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  })[0];

  return (
    <div className="space-y-7">
      <header className="relative border-b border-ink/15 pb-6">
        <svg
          aria-hidden="true"
          viewBox="0 0 240 70"
          className="pointer-events-none absolute right-0 top-0 hidden h-16 w-56 text-ink/15 sm:block"
        >
          <path
            d="M 4 54 C 44 54 44 18 104 18 C 164 18 166 50 232 38"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle cx="4" cy="54" r="3" fill="#B83A2E" opacity="0.55" />
          <circle cx="232" cy="38" r="3" fill="#F0642D" opacity="0.7" />
        </svg>
        <p className="eyebrow">Public tracking / Waybill</p>
        <h1 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-4xl">
          Track a parcel
        </h1>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-muted">
              Waybill number
            </p>
            <p
              translate="no"
              className="mt-1 break-all font-mono text-lg font-medium tracking-tight text-ink sm:text-xl"
            >
              {data.trackingNo}
            </p>
          </div>
          <StatusBadge status={data.status} className="self-start sm:self-auto" />
        </div>
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-muted">
          <span>
            Current status: <strong className="font-semibold text-ink">{meta.label}</strong>
          </span>
          {latest && (
            <>
              <span aria-hidden="true" className="text-ink/25">
                /
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.08em]">
                Last scan {formatDateTime(latest.createdAt)}
              </span>
            </>
          )}
        </p>
      </header>

      {resource.error && (
        <ErrorState
          compact
          title="Latest scan could not refresh"
          message={resource.error}
          onRetry={() => void resource.reload()}
        />
      )}

      {data.trackingNo && (
        <section aria-labelledby="share-heading">
          <SectionHeading
            id="share-heading"
            eyebrow="Share"
            title="Share this waybill"
            description="Scan the QR code or copy the public link. No login needed."
          />
          <div className="mt-4">
            <TrackingShare trackingNo={data.trackingNo} compact />
          </div>
        </section>
      )}

      <ParcelJourney status={data.status} trackingNo={data.trackingNo} />

      <section aria-label="Order progress">
        <OrderTimeline status={data.status} />
      </section>

      <section aria-labelledby="timeline-heading">
        <SectionHeading
          id="timeline-heading"
          eyebrow="Event log"
          title="Movement timeline"
          description="Every recorded scan for this waybill, newest first."
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void resource.reload()}
              disabled={resource.loading}
            >
              <RefreshCw className={resource.loading ? 'animate-spin' : undefined} />
              Refresh
            </Button>
          }
        />
        <div className="mt-4">
          <Timeline data={data} />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-ink/15 pt-4">
        <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
          <MapPin aria-hidden="true" className="h-3 w-3" />
          Receiver details are never shown publicly
        </p>
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
          Scan notes come from the courier network
        </p>
      </div>
    </div>
  );
}
