import type { Metadata } from 'next';

import { PublicShell } from '@/components/public-shell';

import { TrackView } from './track-view';

interface TrackPageProps {
  params: Promise<{ trackingNo: string }>;
}

export async function generateMetadata({ params }: TrackPageProps): Promise<Metadata> {
  const { trackingNo } = await params;
  return {
    title: `Track ${trackingNo}`,
    description: `Public waybill status and movement timeline for ${trackingNo}.`,
  };
}

export default async function TrackPage({ params }: TrackPageProps) {
  const { trackingNo } = await params;

  return (
    <PublicShell>
      <TrackView trackingNo={trackingNo} />
    </PublicShell>
  );
}
