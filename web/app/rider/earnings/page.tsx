'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { AuthSplash } from '@/components/auth-splash';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { EarningsChart } from '@/components/rider/earnings-chart';
import { EarningsDaysTable } from '@/components/rider/earnings-days-table';
import { EarningsKpi } from '@/components/rider/earnings-kpi';
import { EarningsSkeleton } from '@/components/rider/earnings-skeleton';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { RiderEarnings } from '@/lib/types';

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

function EarningsWorkspace() {
  const [days, setDays] = useState<RangeDays>(7);
  const loadEarnings = useCallback(() => api.riderEarnings(days), [days]);
  const earnings = useApiResource<RiderEarnings | null>(loadEarnings, null);

  const data = earnings.data;
  const coverage = data ? `${formatDate(data.from)} \u2013 ${formatDate(data.to)}` : null;

  return (
    <>
      <PageHeader
        eyebrow="Rider run / Earnings"
        title="Delivery earnings"
        description="See what you earned per day, how the boosted rate kicks in after 10 deliveries, and how close today is to the next tier."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/rider">
                <ArrowLeft />
                Run sheet
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void earnings.reload()}
              disabled={earnings.loading}
            >
              {earnings.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Refresh
            </Button>
          </>
        }
      />

      <Tabs
        value={String(days)}
        onValueChange={(value) => setDays(parseRange(value))}
        className="mt-8"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList aria-label="Earnings range">
            {RANGES.map((range) => (
              <TabsTrigger key={range.days} value={String(range.days)}>
                {range.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {coverage && !earnings.loading && (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              {coverage}
            </p>
          )}
        </div>

        <TabsContent value={String(days)} className="mt-6 space-y-6">
          {earnings.loading ? (
            <EarningsSkeleton />
          ) : earnings.error ? (
            <ErrorState
              title="Could not load earnings"
              message={earnings.error}
              onRetry={() => void earnings.reload()}
            />
          ) : data ? (
            <>
              <EarningsKpi totals={data.totals} rates={data.rates} />
              <EarningsChart daily={data.daily} rates={data.rates} delay={0.05} />
              <EarningsDaysTable daily={data.daily} rates={data.rates} />
            </>
          ) : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

export default function RiderEarningsPage() {
  const { user, ready } = useAuthGuard('RIDER');

  if (!ready || !user) {
    return <AuthSplash label="Opening rider earnings" />;
  }

  return (
    <AppShell user={user}>
      <EarningsWorkspace />
    </AppShell>
  );
}
