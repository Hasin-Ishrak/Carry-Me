'use client';

import { useCallback, type ReactNode } from 'react';
import { PackageSearch, RefreshCw } from 'lucide-react';

import { EmptyState } from '@/components/empty-state';
import { AttachmentPanel } from '@/components/parcels/attachment-panel';
import { ParcelJourney } from '@/components/parcel-journey';
import { OrderTimeline } from '@/components/order-timeline';
import { TrackingShare } from '@/components/share/tracking-share';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useApiResource } from '@/hooks/use-api-resource';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import {
  failureReasonLabel,
  parcelTrackingNo,
  paymentLabel,
  paymentTypeOf,
  collectibleAmount,
  statusMeta,
} from '@/lib/status';
import type { Parcel, ParcelEvent, Role } from '@/lib/types';

export function ParcelDetailSheet({
  parcel,
  open,
  onOpenChange,
  role,
  canEditAttachments,
  children,
}: {
  parcel: Parcel | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional viewer role. When supplied, only merchants can edit attachments. */
  role?: Role;
  /** Overrides the pending-status default for attachment editing. */
  canEditAttachments?: boolean;
  children?: ReactNode;
}) {
  const loader = useCallback(
    () => (parcel ? api.getParcelEvents(parcel.id) : Promise.resolve([])),
    [parcel?.id],
  );
  const events = useApiResource<ParcelEvent[]>(loader, []);

  if (!parcel) return null;

  const meta = statusMeta(parcel.status);
  const trackingNo = parcel.trackingNo?.trim() ? parcelTrackingNo(parcel) : null;
  // The API enforces ownership; this only decides whether the form is shown.
  const attachmentEditingAllowed = canEditAttachments ?? parcel.status === 'PENDING';
  const showAttachmentEditor =
    attachmentEditingAllowed && (role === undefined || role === 'MERCHANT');
  const latestFailure = [...events.data]
    .reverse()
    .find((event) => event.status === 'FAILED');

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <p className="eyebrow">Waybill detail</p>
          <SheetTitle className="break-all font-mono text-base">
            {parcel.trackingNo ?? parcel.id}
          </SheetTitle>
          <SheetDescription>{meta.description}</SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-5 pb-8 sm:px-6">
          <ParcelJourney status={parcel.status} trackingNo={parcel.trackingNo} />
          <OrderTimeline status={parcel.status} />

          <dl className="grid grid-cols-1 gap-3 border border-ink/10 bg-white p-4 sm:grid-cols-2">
            <div>
              <dt className="field-label">Receiver</dt>
              <dd className="mt-1 text-sm font-medium text-ink">{parcel.receiverName}</dd>
              <dd className="mt-0.5 text-[12px] text-ink-muted">{parcel.receiverAddress}</dd>
              {parcel.receiverPhone && (
                <dd className="mt-0.5 font-mono text-[11px] text-ink-muted">
                  {parcel.receiverPhone}
                </dd>
              )}
            </div>
            <div className="space-y-2">
              <div>
                <dt className="field-label">Payment</dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  {paymentLabel(paymentTypeOf(parcel))}
                </dd>
              </div>
              <div>
                <dt className="field-label">
                  {paymentTypeOf(parcel) === 'COD' ? 'Collect on delivery' : 'Rider collection'}
                </dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-ink">
                  {paymentTypeOf(parcel) === 'COD'
                    ? formatMoney(collectibleAmount(parcel))
                    : 'Nothing to collect'}
                </dd>
              </div>
              <div>
                <dt className="field-label">Current status</dt>
                <dd className="mt-1">
                  <StatusBadge status={parcel.status} />
                </dd>
              </div>
            </div>
          </dl>

          {latestFailure?.reasonCode && (
            <div className="border border-signal/30 bg-signal-soft/50 p-4">
              <p className="field-label text-signal-dark">Failure reason</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {failureReasonLabel(latestFailure.reasonCode)}
              </p>
              {latestFailure.note && (
                <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
                  {latestFailure.note}
                </p>
              )}
            </div>
          )}

          {trackingNo && (
            <section aria-labelledby="detail-share-heading">
              <h3 id="detail-share-heading" className="eyebrow">
                Share
              </h3>
              <div className="mt-3">
                <TrackingShare trackingNo={trackingNo} />
              </div>
            </section>
          )}

          <AttachmentPanel parcel={parcel} canEdit={showAttachmentEditor} />

          <section aria-labelledby="detail-events-heading">
            <div className="flex items-center justify-between gap-3">
              <h3 id="detail-events-heading" className="eyebrow">
                Event log
              </h3>
              <Button
                variant="outline"
                size="xs"
                onClick={() => void events.reload()}
                disabled={events.loading}
              >
                <RefreshCw className={events.loading ? 'animate-spin' : undefined} />
                Refresh
              </Button>
            </div>
            <div className="mt-3">
              {events.loading && events.data.length === 0 ? (
                <p className="text-[12px] text-ink-muted">Loading events…</p>
              ) : events.error ? (
                <p className="text-[12px] text-destructive">{events.error}</p>
              ) : events.data.length === 0 ? (
                <EmptyState
                  compact
                  icon={<PackageSearch />}
                  title="No events yet"
                  description="This waybill has no scan history yet."
                />
              ) : (
                <ol className="space-y-3">
                  {[...events.data].reverse().map((event, index) => (
                    <li
                      key={`${event.createdAt}-${event.status}-${index}`}
                      className="border-l-2 border-ink/15 pl-3"
                    >
                      <p className="text-[12px] font-semibold text-ink">
                        {statusMeta(event.status).label}
                      </p>
                      <p className="font-mono text-[10px] text-ink-muted">
                        {formatDateTime(event.createdAt)}
                      </p>
                      {event.reasonCode && (
                        <p className="mt-1 text-[12px] text-signal-dark">
                          {failureReasonLabel(event.reasonCode)}
                        </p>
                      )}
                      {event.note && (
                        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
                          {event.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
