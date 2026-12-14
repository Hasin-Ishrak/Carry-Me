'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { gsap } from 'gsap';
import { Check, Copy, ExternalLink, Loader2, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { cn } from '@/lib/utils';

/**
 * Public tracking link + QR card. The URL is derived from `window.location`
 * inside an effect so the server render and the first client render stay equal.
 */
export function TrackingShare({
  trackingNo,
  compact = false,
}: {
  trackingNo: string;
  compact?: boolean;
}) {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fallbackRef = useRef<HTMLInputElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    setUrl(`${window.location.origin}/track/${encodeURIComponent(trackingNo)}`);
  }, [trackingNo]);

  useEffect(() => {
    if (!url || reducedMotion) return;
    const root = rootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        root,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' },
      );
      gsap.fromTo(
        '[data-share-qr]',
        { opacity: 0, scale: 0.94 },
        { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.6)', delay: 0.08 },
      );
    }, root);

    return () => ctx.revert();
  }, [url, reducedMotion]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyLink() {
    if (!url || copying) return;
    setCopying(true);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API not available');
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setShowFallback(false);
      toast.success('Tracking link copied', { description: url });
    } catch {
      // Older browsers or denied permission: show the link so it can be copied by hand.
      setShowFallback(true);
      toast.error('Could not copy automatically', {
        description: 'The link is shown below. Select it and copy.',
      });
      window.setTimeout(() => {
        fallbackRef.current?.focus();
        fallbackRef.current?.select();
      }, 0);
    } finally {
      setCopying(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        'relative overflow-hidden border border-ink/10 bg-white',
        compact ? 'p-3' : 'p-4',
      )}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px route-rule opacity-60" />

      <div
        className={cn(
          'flex gap-4',
          compact ? 'flex-col' : 'flex-col items-start sm:flex-row sm:items-center',
        )}
      >
        <div
          data-share-qr
          role="img"
          aria-label={url ? `QR code linking to ${url}` : 'Tracking QR code loading'}
          className="flex shrink-0 items-center justify-center border border-ink/15 bg-white p-2"
        >
          {url ? (
            <QRCodeSVG
              value={url}
              size={compact ? 104 : 132}
              level="M"
              marginSize={2}
              bgColor="#FFFFFF"
              fgColor="#0C1B2A"
              title={`Tracking QR code for ${trackingNo}`}
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex items-center justify-center bg-fog"
              style={{ width: compact ? 104 : 132, height: compact ? 104 : 132 }}
            >
              <QrCode className="h-7 w-7 text-ink/30" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="eyebrow flex items-center gap-1.5">
            <QrCode className="h-3 w-3 text-route" aria-hidden="true" />
            Public link
          </p>

          <p
            className="truncate font-mono text-[11px] text-ink-muted"
            title={url || undefined}
            translate="no"
          >
            {url || 'Building link\u2026'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => void copyLink()}
              disabled={!url || copying}
              aria-label="Copy the public tracking link"
            >
              {copying ? (
                <Loader2 className="animate-spin" />
              ) : copied ? (
                <Check className="text-delivery-dark" />
              ) : (
                <Copy />
              )}
              {copied ? 'Copied' : 'Copy link'}
            </Button>

            {url && (
              <Button asChild size="xs" variant="ghost">
                <Link
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open the public tracking page for ${trackingNo} in a new tab`}
                >
                  <ExternalLink />
                  Open tracking page
                </Link>
              </Button>
            )}
          </div>

          {showFallback && url && (
            <div className="space-y-1">
              <label htmlFor="tracking-share-fallback" className="field-label">
                Tracking link
              </label>
              <Input
                id="tracking-share-fallback"
                ref={fallbackRef}
                readOnly
                value={url}
                translate="no"
                className="font-mono text-[11px]"
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
