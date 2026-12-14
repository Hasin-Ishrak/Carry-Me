'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { BellRing, Loader2, X } from 'lucide-react';

import { TrackingLink } from '@/components/tracking-link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ASSIGNMENT_DECLINE_REASONS } from '@/lib/status';
import type { RiderDeclineNotice } from '@/lib/types';

const POLL_INTERVAL_MS = 12_000;
const MAX_VISIBLE = 5;

function noticeTime(notice: RiderDeclineNotice): number {
  const time = new Date(notice.createdAt).getTime();
  return Number.isFinite(time) ? time : 0;
}

function reasonLabel(reason: string): string {
  const match = ASSIGNMENT_DECLINE_REASONS.find((item) => item.value === reason);
  if (match) return match.label;
  const cleaned = reason?.replaceAll('_', ' ').trim();
  if (!cleaned) return 'No reason recorded';
  return cleaned.charAt(0) + cleaned.slice(1).toLowerCase();
}

/**
 * Redis-backed rider decline notices. Polls while the board is visible and
 * fails quietly: the register keeps working when the notice feed is down.
 */
export function RiderDeclineBanner({ refreshKey = 0 }: { refreshKey?: number }) {
  const [notices, setNotices] = useState<RiderDeclineNotice[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [clearing, setClearing] = useState(false);
  const listId = useId();
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const next = await api.listRiderDeclines();
      if (!mounted.current) return;
      setNotices(Array.isArray(next) ? next : []);
    } catch {
      // Quiet by design: a missing notice feed must not break dispatch work.
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [load]);

  // The board bumps refreshKey after an assignment so a fast decline shows up.
  useEffect(() => {
    if (refreshKey > 0) void load();
  }, [refreshKey, load]);

  const sorted = useMemo(
    () => [...notices].sort((a, b) => noticeTime(b) - noticeTime(a)),
    [notices],
  );

  async function dismissAll() {
    if (clearing) return;
    setClearing(true);
    try {
      await api.clearRiderDeclines();
      setNotices([]);
      setExpanded(false);
    } catch {
      // Keep the notices on screen; the next poll retries.
    } finally {
      if (mounted.current) setClearing(false);
    }
  }

  if (sorted.length === 0) return null;

  const visible = expanded ? sorted.slice(0, MAX_VISIBLE) : sorted.slice(0, 1);
  const hidden = sorted.length - visible.length;

  return (
    <Alert
      variant="warning"
      role="status"
      aria-live="polite"
      className="border-l-[3px] border-l-signal"
    >
      <BellRing aria-hidden="true" />
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div>
            <AlertTitle>Rider declined — needs a new rider</AlertTitle>
            <AlertDescription className="text-[12px] leading-relaxed text-ink-muted">
              {sorted.length} {sorted.length === 1 ? 'offer needs' : 'offers need'} a new rider.
              Reassign from the register, or dismiss once handled.
            </AlertDescription>
          </div>
          <div className="flex items-center gap-1.5">
            {sorted.length > 1 && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                aria-controls={listId}
              >
                {expanded ? 'Hide declined' : `Show declined (${sorted.length})`}
              </Button>
            )}
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => void dismissAll()}
              disabled={clearing}
            >
              {clearing ? <Loader2 className="animate-spin" /> : <X />}
              Dismiss all
            </Button>
          </div>
        </div>

        <ul id={listId} className="space-y-1.5">
          {visible.map((notice) => (
            <li
              key={notice.id}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-l-2 border-l-signal/50 pl-2.5 text-[11px] leading-relaxed"
            >
              <TrackingLink
                parcel={{ trackingNo: notice.trackingNo, id: notice.parcelId }}
                className="text-[11px]"
              />
              <span className="font-medium text-ink">
                {notice.riderName?.trim() || 'Unknown rider'}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-signal-dark">
                {reasonLabel(notice.reason)}
              </span>
              {notice.note?.trim() && (
                <span className="max-w-[320px] truncate text-ink-muted" title={notice.note}>
                  “{notice.note.trim()}”
                </span>
              )}
              <time
                dateTime={notice.createdAt}
                className="ml-auto whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted"
              >
                {formatDateTime(notice.createdAt)}
              </time>
            </li>
          ))}
        </ul>

        {hidden > 0 && (
          <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
            {expanded
              ? `${hidden} more ${hidden === 1 ? 'notice' : 'notices'} beyond the first ${MAX_VISIBLE}`
              : `${hidden} more ${hidden === 1 ? 'notice' : 'notices'} · show declined to review`}
          </p>
        )}
      </div>
    </Alert>
  );
}
