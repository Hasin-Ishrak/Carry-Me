'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';

import { AnalyticsSkeleton } from '@/components/analytics/analytics-skeleton';
import { ExportQuotaCard } from '@/components/analytics/export-quota-card';
import { KpiStrip } from '@/components/analytics/kpi-strip';
import { OrdersTrendChart } from '@/components/analytics/orders-trend-chart';
import { PaymentMixChart } from '@/components/analytics/payment-mix-chart';
import { RevenueTrendChart } from '@/components/analytics/revenue-trend-chart';
import { StatusMixChart } from '@/components/analytics/status-mix-chart';
import { TopAreasChart } from '@/components/analytics/top-areas-chart';
import { AppShell } from '@/components/app-shell';
import { AuthSplash } from '@/components/auth-splash';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { ExportQuota, MerchantAnalytics } from '@/lib/types';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const;

type RangeDays = (typeof RANGES)[number]['days'];

function parseRange(value: string): RangeDays {
  const parsed = Number(value);
  return parsed === 30 || parsed === 90 ? parsed : 7;
}

function AnalyticsWorkspace() {
  const [days, setDays] = useState<RangeDays>(7);
  const loadAnalytics = useCallback(() => api.analytics(days), [days]);
  const analytics = useApiResource<MerchantAnalytics | null>(loadAnalytics, null);
  const quota = useApiResource<ExportQuota | null>(api.exportQuota, null);

  const data = analytics.data;
  const coverage = data ? `${formatDate(data.from)} \u2013 ${formatDate(data.to)}` : null;

  return (
    <>
      <PageHeader
        eyebrow="Merchant console / Analytics"
        title="Delivery analytics"
        description="Read delivery performance, cash-on-delivery collection and the zones carrying your volume. Every chart follows the selected window."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/merchant">
              <ArrowLeft />
              Manifest
            </Link>
          </Button>
        }
      />

      <Tabs
        value={String(days)}
        onValueChange={(value) => setDays(parseRange(value))}
        className="mt-8"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList aria-label="Analytics range">
            {RANGES.map((range) => (
              <TabsTrigger key={range.days} value={String(range.days)}>
                {range.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex flex-wrap items-center gap-3">
            {coverage && !analytics.loading && (
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                {coverage}
              </p>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void analytics.reload()}
              disabled={analytics.loading}
            >
              {analytics.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Refresh
            </Button>
          </div>
        </div>

        <TabsContent value={String(days)} className="mt-6 space-y-6">
          {analytics.loading ? (
            <AnalyticsSkeleton />
          ) : analytics.error ? (
            <ErrorState
              title="Could not load analytics"
              message={analytics.error}
              onRetry={() => void analytics.reload()}
            />
          ) : data ? (
            <>
              <KpiStrip totals={data.totals} />

              <div className="grid gap-5 lg:grid-cols-2">
                <OrdersTrendChart daily={data.daily} delay={0.05} />
                <RevenueTrendChart daily={data.daily} delay={0.12} />
                <StatusMixChart slices={data.statusMix} delay={0.05} />
                <TopAreasChart areas={data.topAreas} delay={0.12} />
                <PaymentMixChart mix={data.paymentMix} delay={0.05} />
                <ExportQuotaCard
                  quota={quota.data}
                  loading={quota.loading}
                  error={quota.error}
                  analytics={data}
                  delay={0.12}
                  onQuotaRefresh={() => quota.reload()}
                  onRetry={() => void quota.reload()}
                />
              </div>
            </>
          ) : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

export default function MerchantAnalyticsPage() {
  const { user, ready } = useAuthGuard('MERCHANT');

  if (!ready || !user) {
    return <AuthSplash label="Opening delivery analytics" />;
  }

  return (
    <AppShell user={user}>
      <AnalyticsWorkspace />
    </AppShell>
  );
}
