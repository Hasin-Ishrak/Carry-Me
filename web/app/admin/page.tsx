'use client';

import { useMemo, useState } from 'react';
import { Boxes, Check, CircleAlert, Clock, Eye, Loader2, RefreshCw, X } from 'lucide-react';

import { AssignRider } from '@/components/admin/assign-rider';
import { FailedIntake } from '@/components/admin/failed-intake';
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
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatDuration, formatMoney } from '@/lib/format';
import {
  collectibleAmount,
  delayedFor,
  isDelayed,
  isTerminal,
  parcelTrackingNo,
  parcelZoneName,
  paymentLabel,
  paymentTypeOf,
} from '@/lib/status';
import type { FailedIntakeJob, Parcel, User, Zone } from '@/lib/types';

function AdminWorkspace() {
  const parcels = useApiResource<Parcel[]>(api.listParcels, []);
  const users = useApiResource<User[]>(api.listUsers, []);
  const zones = useApiResource<Zone[]>(api.listZones, []);
  const intake = useApiResource<FailedIntakeJob[]>(api.listFailedIntake, []);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Parcel | null>(null);
  const [approveTarget, setApproveTarget] = useState<Parcel | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const riders = useMemo(() => users.data.filter((user) => user.role === 'RIDER'), [users.data]);

  const now = Date.now();
  const sortedParcels = useMemo(
    () =>
      [...parcels.data].sort((a, b) => {
        const aTime = new Date(a.createdAt).getTime();
        const bTime = new Date(b.createdAt).getTime();
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      }),
    [parcels.data],
  );
  const delayed = useMemo(
    () =>
      [...parcels.data]
        .filter((parcel) => isDelayed(parcel))
        .sort((a, b) => delayedFor(b, Date.now()) - delayedFor(a, Date.now())),
    [parcels.data],
  );

  const stats = useMemo(() => {
    const awaiting = parcels.data.filter((parcel) => parcel.status === 'PENDING').length;
    const unassigned = parcels.data.filter(
      (parcel) => !isTerminal(parcel.status) && !parcel.riderId,
    ).length;
    return [
      { label: 'In network', value: parcels.data.length, tone: 'default' as const },
      { label: 'Awaiting approval', value: awaiting, tone: 'muted' as const },
      { label: 'Unassigned', value: unassigned, tone: 'route' as const },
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
    ]);
  };

  function handleAssigned(parcel: Parcel, rider: User) {
    parcels.setData((current) =>
      current.map((item) =>
        item.id === parcel.id
          ? {
              ...item,
              riderId: rider.id,
              rider: { id: rider.id, name: rider.name, email: rider.email },
            }
          : item,
      ),
    );
    setNotice(`${parcelTrackingNo(parcel)} assigned to ${rider.name}.`);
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
      setNotice(`${parcelTrackingNo(parcel)} approved and ready for pickup.`);
    } catch (cause) {
      setActionError(errorMessage(cause));
      setApproveTarget(null);
    } finally {
      setApprovingId(null);
    }
  }

  const assignCell = (parcel: Parcel) => (
    <AssignRider
      parcel={parcel}
      riders={riders}
      ridersLoading={users.loading && users.data.length === 0}
      ridersError={users.error}
      onAssigned={handleAssigned}
    />
  );

  const parcelColumns: ManifestColumn<Parcel>[] = [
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
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={parcels.loading || users.loading || zones.loading || intake.loading}
          >
            {parcels.loading || users.loading || zones.loading || intake.loading ? (
              <Loader2 className="animate-spin" />
            ) : (
              <RefreshCw />
            )}
            Refresh board
          </Button>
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
            description="Assign open parcels to a rider rostered in the same zone. Final parcels are locked."
            actions={<Badge variant="secondary">{parcels.data.length} total</Badge>}
          />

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
                <ManifestTable
                  rows={sortedParcels}
                  columns={parcelColumns}
                  caption="All network parcels with rider assignment"
                  minWidthClass="min-w-[1220px]"
                  renderActions={(parcel) => (
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {parcel.status === 'PENDING' && (
                        <Button
                          size="xs"
                          onClick={() => setApproveTarget(parcel)}
                          disabled={approvingId === parcel.id}
                        >
                          {approvingId === parcel.id ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Check />
                          )}
                          Approve
                        </Button>
                      )}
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
                ? `Waybill ${parcelTrackingNo(approveTarget)} will move to Ready for pickup. The merchant and customer will see the approval. The rider can collect it after approval.`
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
