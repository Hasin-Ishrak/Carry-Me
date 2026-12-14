'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Check, CircleAlert, Clock, Eye, Loader2, RefreshCw, X } from 'lucide-react';

import { ArrivingSoon } from '@/components/admin/arriving-soon';
import { AssignRiderDialog } from '@/components/admin/assign-rider-dialog';
import { AssignmentCell } from '@/components/admin/assign-rider';
import { FailedIntake } from '@/components/admin/failed-intake';
import { RegisterTable } from '@/components/admin/register-table';
import { RiderDeclineBanner } from '@/components/admin/rider-decline-banner';
import { AppShell } from '@/components/app-shell';
import { AuthSplash } from '@/components/auth-splash';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ManifestSkeleton } from '@/components/manifest-skeleton';
import { ManifestTable, type ManifestColumn } from '@/components/manifest-table';
import { OrderTimeline } from '@/components/order-timeline';
import { PageHeader } from '@/components/page-header';
import { ParcelDetailSheet } from '@/components/parcel-detail-sheet';
import { SectionHeading } from '@/components/section-heading';
import { StatStrip } from '@/components/stat-strip';
import { StatusBadge } from '@/components/status-badge';
import { TrackingLink } from '@/components/tracking-link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatDuration, formatMoney } from '@/lib/format';
import {
  collectibleAmount,
  delayedFor,
  failureReasonLabel,
  isDelayed,
  parcelTrackingNo,
  parcelZoneName,
  paymentLabel,
  paymentTypeOf,
  statusMeta,
} from '@/lib/status';
import type {
  FailedIntakeJob,
  Parcel,
  ParcelStatus,
  QueuedIntakeJob,
  User,
  Zone,
} from '@/lib/types';

type RegisterTab = 'active' | 'successful' | 'exceptions';

const ACTIVE_STATUSES: ParcelStatus[] = [
  'PENDING',
  'APPROVED',
  'ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
];
const SUCCESS_STATUSES: ParcelStatus[] = ['DELIVERED'];
const EXCEPTION_STATUSES: ParcelStatus[] = ['FAILED', 'RETURNED', 'CANCELLED'];
const FRESH_WINDOW_MS = 2 * 60 * 60 * 1000;
const BOARD_POLL_MS = 10_000;
const RELEASE_REFRESH_MS = 5_000;

/** Coarse "time since the last successful sweep" label. */
function updatedAgo(lastUpdated: number, now: number): string {
  const seconds = Math.max(Math.round((now - lastUpdated) / 1000), 0);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

function parcelTime(parcel: Parcel): number {
  const time = new Date(parcel.createdAt).getTime();
  return Number.isFinite(time) ? time : 0;
}

function newestFirst(a: Parcel, b: Parcel): number {
  return parcelTime(b) - parcelTime(a);
}

// Dispatch order: approved parcels with no rider first, then pending approvals,
// then live rider offers, then everything already moving.
function dispatchRank(parcel: Parcel): number {
  if (parcel.status === 'APPROVED' && !parcel.riderId) return 0;
  if (parcel.status === 'PENDING') return 1;
  if (parcel.status === 'ASSIGNED') return 2;
  if (!parcel.riderId) return 3;
  return 4;
}

function dispatchOrder(a: Parcel, b: Parcel): number {
  return dispatchRank(a) - dispatchRank(b) || newestFirst(a, b);
}

// Subtle accents: signal marks work that still needs a rider, route marks live
// rider offers and freight booked in the last two hours. A fresh row keeps a
// stronger stripe; the tint still stacks on top.
function activeRowClassName(parcel: Parcel, now: number): string | undefined {
  const unassigned = !parcel.riderId;
  const waitingForRider = parcel.status === 'ASSIGNED';
  const age = now - parcelTime(parcel);
  const fresh = age >= 0 && age <= FRESH_WINDOW_MS;

  if (waitingForRider) {
    return fresh
      ? 'border-l-[3px] border-l-route bg-route/[0.09]'
      : 'border-l-2 border-l-route bg-route-soft/50';
  }
  if (unassigned && fresh) return 'border-l-[3px] border-l-signal bg-signal/[0.08]';
  if (unassigned) return 'border-l-2 border-l-signal bg-signal-soft/40';
  if (fresh) return 'border-l-2 border-l-route bg-route/[0.05]';
  return undefined;
}

function AdminWorkspace() {
  const parcels = useApiResource<Parcel[]>(api.listParcels, []);
  const users = useApiResource<User[]>(api.listUsers, []);
  const zones = useApiResource<Zone[]>(api.listZones, []);
  const intake = useApiResource<FailedIntakeJob[]>(api.listFailedIntake, []);
  const queue = useApiResource<QueuedIntakeJob[]>(api.listQueuedIntake, []);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Parcel | null>(null);
  const [approveTarget, setApproveTarget] = useState<Parcel | null>(null);
  const [assignTarget, setAssignTarget] = useState<Parcel | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [registerTab, setRegisterTab] = useState<RegisterTab>('active');
  const [declineRefreshKey, setDeclineRefreshKey] = useState(0);
  const [failureReasons, setFailureReasons] = useState<
    Record<string, { label: string; note: string | null }>
  >({});
  const requestedReasons = useRef<Set<string>>(new Set());
  const syncing = useRef(false);
  const lastReleaseRefresh = useRef(0);
  const riders = useMemo(() => users.data.filter((user) => user.role === 'RIDER'), [users.data]);

  const activeParcels = useMemo(
    () =>
      parcels.data
        .filter((parcel) => ACTIVE_STATUSES.includes(parcel.status))
        .sort(dispatchOrder),
    [parcels.data],
  );
  const successfulParcels = useMemo(
    () =>
      parcels.data
        .filter((parcel) => SUCCESS_STATUSES.includes(parcel.status))
        .sort(newestFirst),
    [parcels.data],
  );
  const exceptionParcels = useMemo(
    () =>
      parcels.data
        .filter((parcel) => EXCEPTION_STATUSES.includes(parcel.status))
        .sort(newestFirst),
    [parcels.data],
  );
  const delayed = useMemo(
    () =>
      [...parcels.data]
        .filter((parcel) => isDelayed(parcel))
        .sort((a, b) => delayedFor(b, Date.now()) - delayedFor(a, Date.now())),
    [parcels.data],
  );

  // The register list has no failure reason on the parcel row. Pull the newest
  // reason per failed waybill once (when the exceptions tab is opened) and cache
  // it; cancelled/returned rows fall back to the status description.
  useEffect(() => {
    if (registerTab !== 'exceptions') return;

    const missing = parcels.data
      .filter((parcel) => parcel.status === 'FAILED' && !requestedReasons.current.has(parcel.id))
      .map((parcel) => parcel.id);
    if (missing.length === 0) return;

    for (const id of missing) requestedReasons.current.add(id);

    void Promise.allSettled(
      missing.map(async (id) => ({
        id,
        failure: [...(await api.getParcelEvents(id))].reverse().find((event) => event.reasonCode),
      })),
    ).then((results) => {
      setFailureReasons((current) => {
        const next = { ...current };
        for (const result of results) {
          if (result.status !== 'fulfilled' || !result.value.failure?.reasonCode) continue;
          next[result.value.id] = {
            label: failureReasonLabel(result.value.failure.reasonCode),
            note: result.value.failure.note?.trim() || null,
          };
        }
        return next;
      });
    });
  }, [parcels.data, registerTab]);

  const queuedJobs = queue.data;
  const activeOffers = useMemo(
    () => parcels.data.filter((parcel) => parcel.status === 'ASSIGNED').length,
    [parcels.data],
  );

  // Silent sweep. Polling must never blank the register or flash an error
  // banner, so every resource reload skips its loading/error reset.
  const syncBoard = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      await Promise.all([
        parcels.reload({ silent: true }),
        users.reload({ silent: true }),
        zones.reload({ silent: true }),
        intake.reload({ silent: true }),
        queue.reload({ silent: true }),
      ]);
      setLastUpdated(Date.now());
    } finally {
      syncing.current = false;
    }
  }, [parcels.reload, users.reload, zones.reload, intake.reload, queue.reload]);

  const dialogsOpen = Boolean(viewing || approveTarget || assignTarget);

  // Poll the board every 10s, and on focus/visibility return. A dialog pauses
  // the sweep so a half-finished decision is never pulled out from under it.
  useEffect(() => {
    if (dialogsOpen) return;

    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      void syncBoard();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void syncBoard();
    };

    const timer = window.setInterval(tick, BOARD_POLL_MS);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [dialogsOpen, syncBoard]);

  // Countdowns need a 1s clock; an idle board only needs a slow one to keep
  // the "Updated … ago" label honest.
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(
      () => setNow(Date.now()),
      queuedJobs.length > 0 || activeOffers > 0 ? 1_000 : 5_000,
    );
    return () => window.clearInterval(timer);
  }, [queuedJobs.length, activeOffers]);

  const initialSettled =
    !parcels.loading && !users.loading && !zones.loading && !intake.loading && !queue.loading;

  useEffect(() => {
    if (initialSettled && lastUpdated === null) setLastUpdated(Date.now());
  }, [initialSettled, lastUpdated]);

  // A queued job reaching its release time means the worker is about to turn it
  // into a parcel. Pull the board and the queue, at most once per 5s.
  useEffect(() => {
    if (queuedJobs.length === 0) return;
    const released = queuedJobs.some((job) => new Date(job.releaseAt).getTime() <= now);
    if (!released) return;

    const stamp = Date.now();
    if (stamp - lastReleaseRefresh.current < RELEASE_REFRESH_MS) return;
    lastReleaseRefresh.current = stamp;
    void syncBoard();
  }, [now, queuedJobs, syncBoard]);

  // A rider offer reaching its expiry means the worker is about to bounce the
  // parcel back to APPROVED. Pull the board at most once per 5s.
  useEffect(() => {
    if (activeOffers === 0) return;
    const expired = parcels.data.some((parcel) => {
      if (parcel.status !== 'ASSIGNED' || !parcel.offerExpiresAt) return false;
      const expires = new Date(parcel.offerExpiresAt).getTime();
      return Number.isFinite(expires) && expires <= now;
    });
    if (!expired) return;

    const stamp = Date.now();
    if (stamp - lastReleaseRefresh.current < RELEASE_REFRESH_MS) return;
    lastReleaseRefresh.current = stamp;
    void syncBoard();
  }, [now, activeOffers, parcels.data, syncBoard]);

  const stats = useMemo(() => {
    const awaiting = parcels.data.filter((parcel) => parcel.status === 'PENDING').length;
    const awaitingRider = parcels.data.filter((parcel) => parcel.status === 'APPROVED').length;
    const offersOut = parcels.data.filter((parcel) => parcel.status === 'ASSIGNED').length;
    return [
      { label: 'In network', value: parcels.data.length, tone: 'default' as const },
      { label: 'Awaiting approval', value: awaiting, tone: 'muted' as const },
      { label: 'Awaiting rider', value: awaitingRider, tone: 'signal' as const },
      { label: 'Rider offers', value: offersOut, tone: 'route' as const },
      { label: 'Delayed', value: delayed.length, tone: 'signal' as const },
      { label: 'Intake errors', value: intake.data.length, tone: 'signal' as const },
    ];
  }, [parcels.data, delayed.length, intake.data.length]);

  const refreshAll = () => {
    void Promise.all([
      parcels.reload(),
      users.reload(),
      zones.reload(),
      intake.reload(),
      queue.reload(),
    ]).then(() => setLastUpdated(Date.now()));
  };

  function handleAssigned(parcel: Parcel, rider: User) {
    // The assign endpoint returns the updated parcel (status ASSIGNED), so merge
    // the server row and fall back to the rider just picked.
    parcels.setData((current) =>
      current.map((item) =>
        item.id === parcel.id
          ? {
              ...item,
              ...parcel,
              riderId: parcel.riderId ?? rider.id,
              rider: parcel.rider ?? { id: rider.id, name: rider.name, email: rider.email },
            }
          : item,
      ),
    );
    setNotice(
      `${parcelTrackingNo(parcel)} offer sent to ${rider.name}. Reassign unlocks if the rider declines or the offer expires.`,
    );
    // A fast decline can land right after the assignment; pull the notice feed.
    setDeclineRefreshKey((value) => value + 1);
    void users.reload({ silent: true });
  }

  async function approveParcel(parcel: Parcel) {
    setApprovingId(parcel.id);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await api.approveParcel(parcel.id);
      parcels.setData((current) =>
        current.map((item) => (item.id === parcel.id ? { ...item, ...updated } : item)),
      );
      setApproveTarget(null);
      setNotice(`${parcelTrackingNo(parcel)} approved. Use Assign rider to send the offer.`);
      // Approval changes the dispatch counters on the roster view.
      void users.reload({ silent: true });
    } catch (cause) {
      setActionError(errorMessage(cause));
      setApproveTarget(null);
    } finally {
      setApprovingId(null);
    }
  }

  const assignCell = (parcel: Parcel) => (
    <AssignmentCell
      parcel={parcel}
      riders={riders}
      ridersLoading={users.loading && users.data.length === 0}
      ridersError={users.error}
      onOpen={(target) => setAssignTarget(target)}
      onApprove={(target) => setApproveTarget(target)}
      approving={approvingId === parcel.id}
      now={now}
    />
  );

  const activeColumns: ManifestColumn<Parcel>[] = [
    {
      id: 'tracking',
      header: 'Waybill',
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
      mobileSpan: 2,
      render: (parcel) => (
        <div className="max-w-[240px]">
          <p className="truncate font-medium text-ink">{parcel.receiverName}</p>
          <p
            className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-ink-muted"
            title={parcel.receiverAddress}
          >
            {parcel.receiverAddress}
          </p>
          {parcel.receiverPhone && (
            <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
              {parcel.receiverPhone}
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'zone',
      header: 'Zone',
      render: (parcel) => (
        <span className="text-[12px] text-ink-muted">
          {parcelZoneName(parcel, zones.data)}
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
    {
      id: 'assign',
      header: 'Rider assignment',
      mobileSpan: 2,
      render: (parcel) => assignCell(parcel),
    },
    {
      id: 'cod',
      header: 'Payment',
      render: (parcel) => (
        <div>
          <span className="font-mono text-[12px] tabular-nums text-ink">
            {paymentTypeOf(parcel) === 'PREPAID'
              ? 'Prepaid'
              : formatMoney(collectibleAmount(parcel))}
          </span>
          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
            {paymentLabel(paymentTypeOf(parcel))}
          </p>
        </div>
      ),
    },
    {
      id: 'booked',
      header: 'Booked',
      render: (parcel) => (
        <span className="whitespace-nowrap font-mono text-[10px] text-ink-muted">
          {formatDateTime(parcel.createdAt)}
        </span>
      ),
    },
  ];

  const successfulColumns: ManifestColumn<Parcel>[] = [
    {
      id: 'tracking',
      header: 'Waybill',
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
      mobileSpan: 2,
      render: (parcel) => (
        <div className="max-w-[240px]">
          <p className="truncate font-medium text-ink-muted">{parcel.receiverName}</p>
          <p
            className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-ink-muted/80"
            title={parcel.receiverAddress}
          >
            {parcel.receiverAddress}
          </p>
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
      id: 'status',
      header: 'Outcome',
      render: (parcel) => (
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
          {statusMeta(parcel.status).label}
        </span>
      ),
    },
    {
      id: 'cod',
      header: 'Payment',
      render: (parcel) => (
        <span className="font-mono text-[12px] tabular-nums text-ink-muted">
          {paymentTypeOf(parcel) === 'PREPAID'
            ? 'Prepaid'
            : formatMoney(collectibleAmount(parcel))}
        </span>
      ),
    },
    {
      id: 'booked',
      header: 'Booked',
      render: (parcel) => (
        <span className="whitespace-nowrap font-mono text-[10px] text-ink-muted">
          {formatDateTime(parcel.createdAt)}
        </span>
      ),
    },
  ];

  const exceptionColumns: ManifestColumn<Parcel>[] = [
    {
      id: 'tracking',
      header: 'Waybill',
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
      mobileSpan: 2,
      render: (parcel) => (
        <div className="max-w-[220px]">
          <p className="truncate text-[12px] font-medium text-ink">{parcel.receiverName}</p>
          <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">
            {parcel.receiverAddress}
          </p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      render: (parcel) => <StatusBadge status={parcel.status} />,
    },
    {
      id: 'reason',
      header: 'Reason',
      mobileSpan: 2,
      render: (parcel) => {
        const reason = failureReasons[parcel.id];
        return (
          <div className="max-w-[260px]">
            <p className="text-[12px] font-medium leading-snug text-signal-dark">
              {reason?.label ?? statusMeta(parcel.status).label}
            </p>
            <p className="mt-0.5 line-clamp-1 text-[10px] leading-snug text-ink-muted">
              {reason?.note ?? statusMeta(parcel.status).description}
            </p>
          </div>
        );
      },
    },
    {
      id: 'booked',
      header: 'Booked',
      render: (parcel) => (
        <span className="whitespace-nowrap font-mono text-[10px] text-ink-muted">
          {formatDateTime(parcel.createdAt)}
        </span>
      ),
    },
  ];

  const delayedColumns: ManifestColumn<Parcel>[] = [
    {
      id: 'tracking',
      header: 'Waybill',
      primary: true,
      render: (parcel) => <TrackingLink parcel={parcel} />,
    },
    {
      id: 'receiver',
      header: 'Receiver',
      mobileSpan: 2,
      render: (parcel) => (
        <div className="max-w-[200px]">
          <p className="truncate text-[12px] font-medium text-ink">{parcel.receiverName}</p>
          <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">{parcel.receiverAddress}</p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      render: (parcel) => <StatusBadge status={parcel.status} />,
    },
    {
      id: 'stalled',
      header: 'No movement',
      render: (parcel) => {
        const age = delayedFor(parcel, now);
        return (
          <div>
            <span className="font-mono text-[12px] font-medium text-signal-dark">
              {formatDuration(age)}
            </span>
            <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
              since {formatDateTime(parcel.updatedAt ?? parcel.createdAt)}
            </p>
          </div>
        );
      },
    },
    {
      id: 'assign',
      header: 'Rider',
      mobileSpan: 2,
      render: (parcel) => assignCell(parcel),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Dispatch board / Network"
        title="All parcels, one route view"
        description="Every consignment in the network, the rider roster by zone, and the exceptions that need a human decision."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
              {lastUpdated ? `Updated ${updatedAgo(lastUpdated, now)}` : 'Syncing board…'}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={
                parcels.loading || users.loading || zones.loading || intake.loading || queue.loading
              }
            >
              {parcels.loading || users.loading || zones.loading || intake.loading || queue.loading ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RefreshCw />
              )}
              Refresh board
            </Button>
          </div>
        }
      >
        <StatStrip items={stats} className="mt-6" />
      </PageHeader>

      <div className="mt-8 space-y-10">
        <section aria-labelledby="all-parcels-heading">
          <SectionHeading
            id="all-parcels-heading"
            eyebrow="Manifest"
            title="Parcel register"
            description="Active work, completed deliveries and exceptions sit in separate tabs. Assignment lists riders in the parcel zone first; a rider from another zone is allowed after you confirm. Reassign stays locked while an offer is pending; final parcels are locked."
            actions={<Badge variant="secondary">{parcels.data.length} total</Badge>}
          />

          {queue.data.length > 0 && (
            <div className="mt-4">
              <ArrivingSoon jobs={queue.data} zones={zones.data} now={now} />
            </div>
          )}

          {queue.error && queue.data.length === 0 && (
            <p className="mt-4 text-[11px] leading-relaxed text-destructive">
              Queued intake unavailable: {queue.error}
            </p>
          )}

          <div className="mt-4 space-y-3">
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
                <AlertTitle>Could not update this parcel</AlertTitle>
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

            {users.error && (
              <ErrorState
                compact
                title="Rider roster unavailable"
                message={`${users.error} Rider assignment is paused until the roster loads.`}
                onRetry={() => void users.reload()}
              />
            )}

            {zones.error && (
              <ErrorState
                compact
                title="Zone names unavailable"
                message={`${zones.error} Parcels still show their zone ID.`}
                onRetry={() => void zones.reload()}
              />
            )}

            {parcels.loading && parcels.data.length === 0 && <ManifestSkeleton rows={7} />}

            {parcels.error && parcels.data.length === 0 && (
              <ErrorState message={parcels.error} onRetry={() => void parcels.reload()} />
            )}

            {!parcels.loading && !parcels.error && parcels.data.length === 0 && (
              <EmptyState
                icon={<Boxes />}
                title="No parcels in the network"
                description="Merchant intake will populate the dispatch register. Refresh once a batch has been queued."
              />
            )}

            {parcels.data.length > 0 && (
              <>
                {parcels.error && (
                  <ErrorState
                    compact
                    title="Register refresh failed"
                    message={parcels.error}
                    onRetry={() => void parcels.reload()}
                  />
                )}

                <RiderDeclineBanner refreshKey={declineRefreshKey} />

                <Tabs
                  value={registerTab}
                  onValueChange={(value) => setRegisterTab(value as RegisterTab)}
                  className="mt-5"
                >
                  <TabsList aria-label="Parcel register views">
                    <TabsTrigger value="active">
                      Active
                      <span className="font-mono text-[9px] tabular-nums opacity-70">
                        {activeParcels.length}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="successful">
                      Successful
                      <span className="font-mono text-[9px] tabular-nums opacity-70">
                        {successfulParcels.length}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="exceptions">
                      Exceptions
                      <span className="font-mono text-[9px] tabular-nums opacity-70">
                        {exceptionParcels.length}
                      </span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="active">
                    {activeParcels.length === 0 ? (
                      <EmptyState
                        compact
                        icon={<Boxes />}
                        title="No active parcels"
                        description="Every consignment on the board is either delivered or closed. New intake will surface here."
                      />
                    ) : (
                      <RegisterTable
                        rows={activeParcels}
                        columns={activeColumns}
                        caption="Active parcels awaiting dispatch action"
                        minWidthClass="min-w-[1220px]"
                        rowClassName={(parcel) => activeRowClassName(parcel, now)}
                        renderActions={(parcel) => (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => setViewing(parcel)}
                            >
                              <Eye />
                              View
                            </Button>
                          </div>
                        )}
                      />
                    )}
                  </TabsContent>

                  <TabsContent value="successful">
                    {successfulParcels.length === 0 ? (
                      <EmptyState
                        compact
                        icon={<Check />}
                        title="No delivered parcels yet"
                        description="Completed deliveries land here once the rider closes the last mile."
                      />
                    ) : (
                      <RegisterTable
                        rows={successfulParcels}
                        columns={successfulColumns}
                        caption="Delivered parcels, newest first"
                        minWidthClass="min-w-[1040px]"
                        rowClassName={() => 'bg-fog/30 opacity-75'}
                        renderActions={(parcel) => (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => setViewing(parcel)}
                            >
                              <Eye />
                              View
                            </Button>
                          </div>
                        )}
                      />
                    )}
                  </TabsContent>

                  <TabsContent value="exceptions">
                    {exceptionParcels.length === 0 ? (
                      <EmptyState
                        compact
                        icon={<CircleAlert />}
                        title="No exceptions on the board"
                        description="Failed attempts, returns and cancellations collect here for a human decision."
                      />
                    ) : (
                      <RegisterTable
                        rows={exceptionParcels}
                        columns={exceptionColumns}
                        caption="Parcels with a delivery exception, newest first"
                        minWidthClass="min-w-[1040px]"
                        rowClassName={() => 'border-l-2 border-l-signal bg-signal-soft/40'}
                        renderActions={(parcel) => (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => setViewing(parcel)}
                            >
                              <Eye />
                              View
                            </Button>
                          </div>
                        )}
                      />
                    )}
                  </TabsContent>
                </Tabs>
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="delayed-heading">
          <SectionHeading
            id="delayed-heading"
            eyebrow="Exceptions"
            title="Delayed parcels"
            description="Flagged by the worker’s stuck-parcel sweep. Oldest stall first."
            actions={
              <Badge variant={delayed.length > 0 ? 'warning' : 'secondary'}>
                {delayed.length} delayed
              </Badge>
            }
          />

          <div className="mt-4">
            {parcels.loading && parcels.data.length === 0 && <ManifestSkeleton rows={3} />}

            {parcels.error && parcels.data.length === 0 && (
              <ErrorState
                compact
                title="Delayed parcels unavailable"
                message={parcels.error}
                onRetry={() => void parcels.reload()}
              />
            )}

            {!parcels.loading && !parcels.error && delayed.length === 0 && (
              <EmptyState
                compact
                icon={<Clock />}
                title="No delays on the board"
                description="The worker’s latest stuck-parcel sweep found nothing to flag."
              />
            )}

            {delayed.length > 0 && (
              <ManifestTable
                rows={delayed}
                columns={delayedColumns}
                caption="Parcels flagged delayed by the cron sweep"
                minWidthClass="min-w-[880px]"
              />
            )}
          </div>
        </section>

        <section aria-labelledby="intake-heading" className="pb-2">
          <SectionHeading
            id="intake-heading"
            eyebrow="Intake"
            title="Failed intake jobs"
            description="BullMQ jobs that failed before becoming parcels. Check the payload, reason and attempt count."
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void intake.reload()}
                disabled={intake.loading}
              >
                {intake.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                Refresh intake
              </Button>
            }
          />
          <div className="mt-4">
            <FailedIntake
              jobs={intake.data}
              loading={intake.loading}
              error={intake.error}
              onRetry={() => void intake.reload()}
            />
          </div>
        </section>
      </div>

      <AlertDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve this order?</AlertDialogTitle>
            <AlertDialogDescription>
              {approveTarget
                ? `Waybill ${parcelTrackingNo(approveTarget)} will move to Approved and wait for a rider assignment. The merchant and customer will see the approval. Use Assign rider in the register to send the offer.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(approvingId)}>Keep pending</AlertDialogCancel>
            <AlertDialogAction
              disabled={Boolean(approvingId)}
              onClick={(event) => {
                event.preventDefault();
                if (approveTarget) void approveParcel(approveTarget);
              }}
            >
              {approvingId ? <Loader2 className="animate-spin" /> : <Check />}
              Approve order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AssignRiderDialog
        parcel={assignTarget}
        open={Boolean(assignTarget)}
        riders={riders}
        zones={zones.data}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
        onAssigned={handleAssigned}
      />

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

export default function AdminPage() {
  const { user, ready } = useAuthGuard('ADMIN');

  if (!ready || !user) {
    return <AuthSplash label="Opening dispatch board" />;
  }

  return (
    <AppShell user={user}>
      <AdminWorkspace />
    </AppShell>
  );
}
