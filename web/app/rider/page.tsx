'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  CircleAlert,
  Eye,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Truck,
  Wallet,
  X,
} from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { AuthSplash } from '@/components/auth-splash';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ManifestSkeleton } from '@/components/manifest-skeleton';
import { ManifestTable, type ManifestColumn } from '@/components/manifest-table';
import { OrderTimeline } from '@/components/order-timeline';
import { PageHeader } from '@/components/page-header';
import { ParcelDetailSheet } from '@/components/parcel-detail-sheet';
import { AssignmentOffers } from '@/components/rider/assignment-offers';
import type { DeclineResult } from '@/components/rider/decline-dialog';
import { EarningsSummaryCard } from '@/components/rider/earnings-summary-card';
import { SectionHeading } from '@/components/section-heading';
import { StatStrip } from '@/components/stat-strip';
import { StatusBadge } from '@/components/status-badge';
import { TrackingLink } from '@/components/tracking-link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { api, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import {
  collectibleAmount,
  FAILURE_REASON_CODES,
  FAILURE_REASON_META,
  failureReasonLabel,
  parcelTrackingNo,
  parcelZoneName,
  paymentTypeOf,
  RIDER_ACTION_LABEL,
  RIDER_NOTE_ACTIONS,
  RIDER_TRANSITIONS,
  statusMeta,
} from '@/lib/status';
import type {
  AuthUser,
  FailureReasonCode,
  Parcel,
  ParcelStatus,
  RiderEarnings,
  Zone,
} from '@/lib/types';

interface NoteTarget {
  parcel: Parcel;
  status: ParcelStatus;
}

function actionVariant(status: ParcelStatus): 'default' | 'success' | 'outline' {
  if (status === 'DELIVERED') return 'success';
  if (status === 'FAILED' || status === 'RETURNED') return 'outline';
  return 'default';
}

function RiderWorkspace({ riderZoneId }: { riderZoneId?: string | null }) {
  const parcels = useApiResource<Parcel[]>(api.listParcels, []);
  const zones = useApiResource<Zone[]>(api.listZones, []);
  const loadEarnings = useCallback(() => api.riderEarnings(7), []);
  const earnings = useApiResource<RiderEarnings | null>(loadEarnings, null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Parcel | null>(null);
  const [noteTarget, setNoteTarget] = useState<NoteTarget | null>(null);
  const [note, setNote] = useState('');
  const [reasonCode, setReasonCode] = useState<FailureReasonCode | ''>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const offers = useMemo(
    () => parcels.data.filter((parcel) => parcel.status === 'ASSIGNED'),
    [parcels.data],
  );
  const run = useMemo(
    () => parcels.data.filter((parcel) => parcel.status !== 'ASSIGNED'),
    [parcels.data],
  );

  const stats = useMemo(() => {
    const pendingOffers = parcels.data.filter((parcel) => parcel.status === 'ASSIGNED').length;
    const ready = parcels.data.filter((parcel) => parcel.status === 'PICKED_UP').length;
    const active = parcels.data.filter(
      (parcel) => parcel.status === 'OUT_FOR_DELIVERY',
    ).length;
    const delivered = parcels.data.filter((parcel) => parcel.status === 'DELIVERED').length;
    const issues = parcels.data.filter(
      (parcel) => parcel.status === 'FAILED' || parcel.status === 'RETURNED',
    ).length;
    return [
      {
        label: 'Offers',
        value: pendingOffers,
        tone: 'signal' as const,
        hint: pendingOffers > 0 ? 'Answer to start' : undefined,
      },
      { label: 'Ready for pickup', value: ready, tone: 'route' as const },
      { label: 'Active run', value: active, tone: 'route' as const },
      { label: 'Delivered', value: delivered, tone: 'delivery' as const },
      { label: 'Exceptions', value: issues, tone: 'signal' as const },
    ];
  }, [parcels.data]);

  /**
   * Poll for new dispatch offers. The snapshot of offer ids lets the page tell a
   * genuine new assignment apart from a refresh of one already on screen.
   */
  const assignedIdsRef = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);

  useEffect(() => {
    assignedIdsRef.current = new Set(offers.map((parcel) => parcel.id));
  }, [offers]);

  useEffect(() => {
    busyRef.current = busyId !== null;
  }, [busyId]);

  useEffect(() => {
    let inFlight = false;

    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      if (inFlight || busyRef.current) return;
      inFlight = true;
      try {
        const next = await api.listParcels();
        const known = assignedIdsRef.current;
        const appeared = next.some(
          (parcel) => parcel.status === 'ASSIGNED' && !known.has(parcel.id),
        );
        assignedIdsRef.current = new Set(
          next.filter((parcel) => parcel.status === 'ASSIGNED').map((parcel) => parcel.id),
        );
        parcels.setData(next);
        if (appeared) toast.info('New assignment from dispatch');
      } catch {
        // Background polling stays quiet; manual refresh surfaces the error.
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 10_000);

    return () => window.clearInterval(timer);
  }, [parcels.setData]);

  async function submitStatus(
    parcel: Parcel,
    status: ParcelStatus,
    noteText?: string,
    failureReason?: FailureReasonCode,
  ) {
    if (status === 'FAILED' && !failureReason) {
      setActionError('Choose a failure reason before confirming the failed attempt.');
      return;
    }
    setBusyId(parcel.id);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await api.setParcelStatus(
        parcel.id,
        status,
        noteText?.trim() || undefined,
        failureReason,
      );
      parcels.setData((current) =>
        current.map((item) => (item.id === parcel.id ? { ...item, ...updated } : item)),
      );
      setNoteTarget(null);
      setNote('');
      setReasonCode('');
      setNotice(
        `${parcelTrackingNo(parcel)} updated to ${statusMeta(updated.status).label.toLowerCase()}.`,
      );
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  function startAction(parcel: Parcel, status: ParcelStatus) {
    setActionError(null);
    setNotice(null);
    if (RIDER_NOTE_ACTIONS.includes(status)) {
      setNoteTarget({ parcel, status });
      setNote('');
      setReasonCode('');
      return;
    }
    void submitStatus(parcel, status);
  }

  async function acceptAssignment(parcel: Parcel) {
    setBusyId(parcel.id);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await api.acceptParcel(parcel.id);
      parcels.setData((current) =>
        current.map((item) => (item.id === parcel.id ? { ...item, ...updated } : item)),
      );
      setNotice('Accepted — ready for pickup');
      toast.success('Accepted — ready for pickup');
    } catch (cause) {
      const message = errorMessage(cause);
      setActionError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  async function declineAssignment(
    parcel: Parcel,
    result: DeclineResult,
  ): Promise<boolean> {
    setBusyId(parcel.id);
    setActionError(null);
    setNotice(null);
    try {
      await api.declineParcel(parcel.id, result.reason, result.note);
      // The stop is no longer the rider's job; dispatch owns it again.
      parcels.setData((current) => current.filter((item) => item.id !== parcel.id));
      setNotice(`${parcelTrackingNo(parcel)} declined — returned to dispatch.`);
      toast.success('Declined — returned to dispatch');
      return true;
    } catch (cause) {
      const message = errorMessage(cause);
      setActionError(message);
      toast.error(message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const columns: ManifestColumn<Parcel>[] = [
    {
      id: 'tracking',
      header: 'Stop / waybill',
      primary: true,
      render: (parcel) => (
        <div>
          <TrackingLink parcel={parcel} />
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
            {parcel.id.slice(0, 8)}
          </p>
        </div>
      ),
    },
    {
      id: 'receiver',
      header: 'Receiver',
      render: (parcel) => (
        <div className="max-w-[250px]">
          <p className="truncate font-medium text-ink">{parcel.receiverName}</p>
          <p className="mt-0.5 flex items-start gap-1 text-[11px] leading-snug text-ink-muted">
            <MapPin aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
            <span className="line-clamp-2">{parcel.receiverAddress}</span>
          </p>
          {parcel.receiverPhone && (
            <a
              href={`tel:${parcel.receiverPhone}`}
              className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-route hover:underline"
            >
              <Phone aria-hidden="true" className="h-3 w-3" />
              {parcel.receiverPhone}
            </a>
          )}
        </div>
      ),
    },
    {
      id: 'zone',
      header: 'Zone',
      render: (parcel) => (
        <span className="text-[12px] text-ink-muted">{parcelZoneName(parcel, zones.data)}</span>
      ),
    },
    {
      id: 'cod',
      header: 'Collect',
      render: (parcel) =>
        paymentTypeOf(parcel) === 'PREPAID' ? (
          <div>
            <span className="text-[12px] font-semibold text-delivery-dark">Prepaid</span>
            <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
              No collection
            </p>
          </div>
        ) : (
          <span className="font-mono text-[12px] tabular-nums text-ink">
            {formatMoney(collectibleAmount(parcel))}
          </span>
        ),
    },
    {
      id: 'status',
      header: 'Status',
      mobileSpan: 2,
      render: (parcel) => (
        <div className="space-y-2">
          <StatusBadge status={parcel.status} />
          <OrderTimeline status={parcel.status} compact className="max-w-[310px]" />
        </div>
      ),
    },
  ];

  const transitionsFor = (parcel: Parcel) => RIDER_TRANSITIONS[parcel.status] ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Rider run / Assigned stops"
        title="Today's run"
        description="Work each stop in order. Only valid next actions are shown; failed attempts go back to dispatch for retry or return."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/rider/earnings">
                <Wallet />
                Earnings
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void parcels.reload()} disabled={parcels.loading}>
              {parcels.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Refresh run
            </Button>
          </>
        }
      >
        <StatStrip items={stats} className="mt-6" />
      </PageHeader>

      <div className="mt-8 space-y-6">
        <div className="space-y-3">
          {notice && (
            <Alert variant="success" role="status">
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>{notice}</span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss notice"
                  className="text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </AlertDescription>
            </Alert>
          )}
          {actionError && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Could not complete that action</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Dismiss error"
                  className="text-destructive hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </AlertDescription>
            </Alert>
          )}

          {zones.error && (
            <Alert variant="warning">
              <CircleAlert />
              <AlertTitle>Zone names unavailable</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{zones.error} Stops still load with their zone ID.</span>
                <Button variant="outline" size="xs" onClick={() => void zones.reload()}>
                  <RefreshCw />
                  Retry zones
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </div>

        <EarningsSummaryCard
          data={earnings.data}
          loading={earnings.loading}
          error={earnings.error}
          onRetry={() => void earnings.reload()}
        />

        {offers.length > 0 && (
          <AssignmentOffers
            offers={offers}
            busyId={busyId}
            zones={zones.data}
            riderZoneId={riderZoneId}
            onAccept={(parcel) => void acceptAssignment(parcel)}
            onDecline={declineAssignment}
          />
        )}

        {parcels.loading && parcels.data.length === 0 && <ManifestSkeleton rows={6} />}

        {parcels.error && parcels.data.length === 0 && (
          <ErrorState message={parcels.error} onRetry={() => void parcels.reload()} />
        )}

        {!parcels.loading && !parcels.error && parcels.data.length === 0 && (
          <EmptyState
            icon={<Truck />}
            title="No assignments yet"
            description="Assignments from dispatch will appear here. Accept or decline each offer, then work the stop. This page checks for new offers every 10 seconds."
            action={
              <Button variant="outline" size="sm" onClick={() => void parcels.reload()}>
                <RefreshCw />
                Refresh run
              </Button>
            }
          />
        )}

        {parcels.data.length > 0 && (
          <section className="space-y-4" aria-label="Route sheet">
            {parcels.error && (
              <ErrorState
                compact
                title="Run refresh failed"
                message={parcels.error}
                onRetry={() => void parcels.reload()}
              />
            )}

            {run.length > 0 && (
              <SectionHeading
                eyebrow="Route sheet"
                title="Assigned parcels"
                description={`${run.length} ${run.length === 1 ? 'stop' : 'stops'} on your current sheet.`}
              />
            )}

            {noteTarget && (
              <Card className="border-signal/30 bg-signal-soft/40">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow mb-1.5">Exception note</p>
                      <CardTitle className="text-base">
                        {RIDER_ACTION_LABEL[noteTarget.status]} &middot;{' '}
                        <span className="font-mono text-sm">
                          {parcelTrackingNo(noteTarget.parcel)}
                        </span>
                      </CardTitle>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Close exception note"
                      onClick={() => {
                        setNoteTarget(null);
                        setNote('');
                      }}
                    >
                      <X />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!noteTarget) return;
                      void submitStatus(
                        noteTarget.parcel,
                        noteTarget.status,
                        note,
                        reasonCode || undefined,
                      );
                    }}
                    className="space-y-3"
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor="rider-reason" className="field-label">
                        Failure reason (required)
                      </Label>
                      <Select
                        value={reasonCode || undefined}
                        onValueChange={(value) => setReasonCode(value as FailureReasonCode)}
                        disabled={busyId === noteTarget.parcel.id}
                      >
                        <SelectTrigger id="rider-reason" aria-required="true">
                          <SelectValue placeholder="Choose why the attempt failed" />
                        </SelectTrigger>
                        <SelectContent>
                          {FAILURE_REASON_CODES.map((code) => (
                            <SelectItem key={code} value={code}>
                              {FAILURE_REASON_META[code].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {reasonCode && (
                        <p className="text-[11px] leading-relaxed text-ink-muted">
                          {FAILURE_REASON_META[reasonCode].hint}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="rider-note" className="field-label">
                        Note (optional)
                      </Label>
                      <Input
                        id="rider-note"
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        placeholder="Gate locked / receiver unavailable / refused"
                        maxLength={240}
                        disabled={busyId === noteTarget.parcel.id}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-dashed border-signal/25 pt-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setNoteTarget(null);
                          setNote('');
                          setReasonCode('');
                        }}
                        disabled={busyId === noteTarget.parcel.id}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant={noteTarget.status === 'FAILED' ? 'destructive' : 'secondary'}
                        size="sm"
                        disabled={
                          busyId === noteTarget.parcel.id ||
                          (noteTarget.status === 'FAILED' && !reasonCode)
                        }
                      >
                        {busyId === noteTarget.parcel.id ? (
                          <Loader2 className="animate-spin" />
                        ) : null}
                        Confirm {statusMeta(noteTarget.status).label.toLowerCase()}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}

          {run.length > 0 && (
            <ManifestTable
              rows={run}
              columns={columns}
              caption="Rider assigned parcel run sheet"
              minWidthClass="min-w-[940px]"
              renderActions={(parcel) => {
                const transitions = transitionsFor(parcel);
                const lockedLabel =
                  parcel.status === 'PENDING'
                    ? 'Awaiting approval'
                    : parcel.status === 'ASSIGNED'
                      ? 'Waiting for your response'
                      : parcel.status === 'APPROVED' || parcel.status === 'FAILED'
                        ? 'With dispatch'
                        : 'Run closed';
                if (transitions.length === 0) {
                  return (
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => setViewing(parcel)}
                      >
                        <Eye />
                        View
                      </Button>
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                        {lockedLabel}
                      </span>
                    </div>
                  );
                }

                return (
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setViewing(parcel)}
                    >
                      <Eye />
                      View
                    </Button>
                    {transitions.map((status) => {
                      const isNoteAction = RIDER_NOTE_ACTIONS.includes(status);
                      return (
                        <Button
                          key={status}
                          variant={actionVariant(status)}
                          size="xs"
                          disabled={busyId === parcel.id}
                          onClick={() => startAction(parcel, status)}
                          className={
                            status === 'FAILED'
                              ? 'border-signal/40 text-signal-dark hover:bg-signal-soft'
                              : undefined
                          }
                        >
                          {busyId === parcel.id && !isNoteAction ? (
                            <Loader2 className="animate-spin" />
                          ) : null}
                          {RIDER_ACTION_LABEL[status] ?? statusMeta(status).label}
                        </Button>
                      );
                    })}
                  </div>
                );
              }}
            />
            )}
          </section>
        )}
      </div>

      <ParcelDetailSheet
        parcel={viewing}
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
      />
    </>
  );
}

export default function RiderPage() {
  const { user, ready } = useAuthGuard('RIDER');

  if (!ready || !user) {
    return <AuthSplash label="Opening rider run" />;
  }

  return (
    <AppShell user={user}>
      <RiderWorkspace riderZoneId={user.zoneId} />
    </AppShell>
  );
}
