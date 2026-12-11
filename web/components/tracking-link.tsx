import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { parcelTrackingNo } from '@/lib/status';
import type { Parcel } from '@/lib/types';

export function TrackingLink({
  parcel,
  className,
  external = true,
}: {
  parcel: Pick<Parcel, 'trackingNo' | 'id'>;
  className?: string;
  external?: boolean;
}) {
  const trackingNo = parcelTrackingNo(parcel);
  const isFallback = !parcel.trackingNo?.trim();

  if (isFallback) {
    return (
      <span
        className={cn('font-mono text-[11px] text-ink-muted', className)}
        title="Tracking number not issued yet"
      >
        {trackingNo.slice(0, 12)}
      </span>
    );
  }

  return (
    <Link
      href={`/track/${encodeURIComponent(trackingNo)}`}
      target={external ? '_blank' : undefined}
      rel={external ? 'noreferrer' : undefined}
      className={cn(
        'group inline-flex max-w-full items-center gap-1 rounded-sm font-mono text-[11px] font-medium tracking-tight text-ink underline-offset-4 hover:text-route hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2',
        className,
      )}
      aria-label={`Track waybill ${trackingNo}${external ? ' in a new tab' : ''}`}
    >
      <span translate="no" className="truncate">
        {trackingNo}
      </span>
      <ArrowUpRight className="h-3 w-3 shrink-0 text-ink-muted transition-colors group-hover:text-route" />
    </Link>
  );
}
