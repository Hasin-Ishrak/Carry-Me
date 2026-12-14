'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ChartLine,
  CircleAlert,
  ClipboardList,
  Eye,
  Loader2,
  Pencil,
  RefreshCw,
  X,
} from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { AuthSplash } from '@/components/auth-splash';
import { AddParcelsForm } from '@/components/merchant/add-parcels-form';
import { DailySummaryTable } from '@/components/merchant/daily-summary-table';
import { EditParcelPanel } from '@/components/merchant/edit-parcel-panel';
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
import { Button } from '@/components/ui/button';
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import {
  collectibleAmount,
  parcelTrackingNo,
  parcelZoneName,
  paymentLabel,
  paymentTypeOf,
} from '@/lib/status';
import type { DailyReport, Parcel, Zone } from '@/lib/types';

function MerchantWorkspace() {
  const parcels = useApiResource<Parcel[]>(api.listParcels, []);
  const zones = useApiResource<Zone[]>(api.listZones, []);
  const reports = useApiResource<DailyReport[]>(api.listDailyReports, []);

  const [editing, setEditing] = useState<Parcel | null>(null);
  const [viewing, setViewing] = useState<Parcel | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sortedParcels = useMemo(
    () =>
      [...parcels.data].sort((a, b) => {
        const aTime = new Date(a.createdAt).getTime();
        const bTime = new Date(b.createdAt).getTime();
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      }),
    [parcels.data],
  );

  const stats = useMemo(() => {
    const awaiting = parcels.data.filter((parcel) => parcel.status === 'PENDING').length;
    const awaitingRider = parcels.data.filter(
      (parcel) => parcel.status === 'APPROVED' || parcel.status === 'ASSIGNED',
    ).length;
    const ready = parcels.data.filter((parcel) => parcel.status === 'PICKED_UP').length;
    const moving = parcels.data.filter((parcel) => parcel.status === 'OUT_FOR_DELIVERY').length;
    const delivered = parcels.data.filter((parcel) => parcel.status === 'DELIVERED').length;
    return [
      { label: 'In manifest', value: parcels.data.length, tone: 'default' as const },
      { label: 'Awaiting approval', value: awaiting, tone: 'muted' as const },
      { label: 'Rider assignment', value: awaitingRider, tone: 'route' as const },
      { label: 'Ready for pickup', value: ready, tone: 'route' as const },
      { label: 'On the road', value: moving, tone: 'route' as const },
      { label: 'Delivered', value: delivered, tone: 'delivery' as const },
    ];
  }, [parcels.data]);

  const refreshAll = () => {
    void parcels.reload();
    void reports.reload();
  };

  async function cancelParcel(parcel: Parcel) {
    setBusyId(parcel.id);
    setActionError(null);
    setNotice(null);
    try {
      await api.cancelParcel(parcel.id);
      parcels.setData((current) =>
        current.map((item) =>
          item.id === parcel.id ? { ...item, status: 'CANCELLED' } : item,
        ),
      );
      setConfirmCancel(null);
      setNotice(`Waybill ${parcelTrackingNo(parcel)} was cancelled.`);
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  function handleSaved(updated: Parcel) {
    parcels.setData((current) =>
      current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
    );
    setEditing(null);
    setNotice(`Receiver details updated for ${parcelTrackingNo(updated)}.`);
  }

  const columns: ManifestColumn<Parcel>[] = [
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
      render: (parcel) => (
        <div className="max-w-[240px]">
          <p className="truncate font-medium text-ink">{parcel.receiverName}</p>
          <p className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-ink-muted" title={parcel.receiverAddress}>
            {parcel.receiverAddress}
          </p>
          {parcel.receiverPhone && (
            <p className="mt-0.5 font-mono text-[10px] text-ink-muted">{parcel.receiverPhone}</p>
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
      id: 'booked',
      header: 'Booked',
      render: (parcel) => (
        <span className="whitespace-nowrap font-mono text-[10px] text-ink-muted">
          {formatDateTime(parcel.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Merchant console / Outbound"
        title="Outbound manifest"
        description="Book consignments in bulk, keep receiver details clean, and read the daily close-out. Every row is a waybill in the network."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/merchant/analytics">
                <ChartLine />
                Analytics
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={parcels.loading}
            >
              {parcels.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Refresh
            </Button>
          </>
        }
      >
        <StatStrip items={stats} className="mt-6" />
      </PageHeader>

      <div className="mt-8 space-y-9">
        <AddParcelsForm
          zones={zones.data}
          zonesLoading={zones.loading}
          zonesError={zones.error}
          onRetryZones={() => void zones.reload()}
          onRequestRefresh={() => void parcels.reload()}
        />

        {editing && (
          <EditParcelPanel
            key={editing.id}
            parcel={editing}
            onClose={() => setEditing(null)}
            onSaved={handleSaved}
          />
        )}

        <section aria-labelledby="manifest-heading">
          <SectionHeading
            id="manifest-heading"
            eyebrow="Manifest"
            title="Live consignments"
            description={`${parcels.data.length} ${parcels.data.length === 1 ? 'parcel' : 'parcels'} in your scoped manifest. Booked batches appear after release.`}
            actions={
              <Button variant="outline" size="sm" onClick={() => void parcels.reload()} disabled={parcels.loading}>
                {parcels.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                Refresh list
              </Button>
            }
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
                <AlertTitle>Action failed</AlertTitle>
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

            {parcels.loading && parcels.data.length === 0 && <ManifestSkeleton rows={6} />}

            {parcels.error && parcels.data.length === 0 && (
              <ErrorState message={parcels.error} onRetry={() => void parcels.reload()} />
            )}

            {!parcels.loading && !parcels.error && parcels.data.length === 0 && (
              <EmptyState
                icon={<ClipboardList />}
                title="The manifest is clear"
                description="Queue your first consignment above. Released batches land here with live status and COD."
              />
            )}

            {parcels.data.length > 0 && (
              <>
                {parcels.error && (
                  <ErrorState
                    compact
                    title="Manifest refresh failed"
                    message={parcels.error}
                    onRetry={() => void parcels.reload()}
                  />
                )}
                <ManifestTable
                  rows={sortedParcels}
                  columns={columns}
                  caption="Merchant outbound parcel manifest"
                  minWidthClass="min-w-[980px]"
                  renderActions={(parcel) => {
                    if (parcel.status !== 'PENDING') {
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
                            Locked
                          </span>
                        </div>
                      );
                    }
                    if (confirmCancel === parcel.id) {
                      return (
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-destructive">
                            Cancel waybill?
                          </span>
                          <Button
                            variant="destructive"
                            size="xs"
                            onClick={() => void cancelParcel(parcel)}
                            disabled={busyId === parcel.id}
                            aria-label={`Confirm cancellation of ${parcelTrackingNo(parcel)}`}
                          >
                            {busyId === parcel.id ? (
                              <Loader2 className="animate-spin" />
                            ) : null}
                            Confirm
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setConfirmCancel(null)}
                            disabled={busyId === parcel.id}
                          >
                            Keep
                          </Button>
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
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setEditing(parcel);
                            setNotice(null);
                            setActionError(null);
                          }}
                        >
                          <Pencil />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => {
                            setConfirmCancel(parcel.id);
                            setActionError(null);
                          }}
                          className="text-destructive hover:bg-[#FDF0EB] hover:text-destructive"
                        >
                          Cancel
                        </Button>
                      </div>
                    );
                  }}
                />
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="reports-heading" className="pb-2">
          <SectionHeading
            id="reports-heading"
            eyebrow="Close-out ledger"
            title="Daily summaries"
            description="Orders, delivered, failed, revenue, COD and the busiest zone for each operating day. Download any close-out as a print-ready PDF."
            actions={
              <Button variant="outline" size="sm" onClick={() => void reports.reload()} disabled={reports.loading}>
                {reports.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                Refresh ledger
              </Button>
            }
          />
          <div className="mt-4">
            <DailySummaryTable
              reports={reports.data}
              loading={reports.loading}
              error={reports.error}
              onRetry={() => void reports.reload()}
            />
          </div>
        </section>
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

export default function MerchantPage() {
  const { user, ready } = useAuthGuard('MERCHANT');

  if (!ready || !user) {
    return <AuthSplash label="Opening merchant console" />;
  }

  return (
    <AppShell user={user}>
      <MerchantWorkspace />
    </AppShell>
  );
}
