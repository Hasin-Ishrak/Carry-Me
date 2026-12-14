'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

import { ICON_TONE, StageIcon, isMainStage, type IconTone } from '@/components/timeline-icons';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { MAIN_STAGES, STAGE_LABEL } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { ParcelStatus } from '@/lib/types';

const STAGES = MAIN_STAGES.filter(isMainStage);

type StageState = 'complete' | 'current' | 'future';
type ProgressTone = 'normal' | 'delivered' | 'exception' | 'muted';

interface Progress {
  /** index of the stage the parcel currently sits on, -1 when the route never started */
  current: number;
  /** colour story for the current node */
  tone: ProgressTone;
  /** the lifecycle stopped here (no further stages will be reached) */
  halted: boolean;
  /** plain-language exception shown under the track */
  exception?: string;
}

// CONCEPT: exceptions reuse the real stages. FAILED pins the parcel at OUT_FOR_DELIVERY,
// RETURNED/CANCELLED stop the route without inventing extra steps.
function progressOf(status: ParcelStatus): Progress {
  switch (status) {
    case 'DELIVERED':
      return { current: 5, tone: 'delivered', halted: false };
    case 'OUT_FOR_DELIVERY':
      return { current: 4, tone: 'normal', halted: false };
    case 'PICKED_UP':
      return { current: 3, tone: 'normal', halted: false };
    case 'ASSIGNED':
      return { current: 2, tone: 'normal', halted: false };
    case 'APPROVED':
      return { current: 1, tone: 'normal', halted: false };
    case 'FAILED':
      return {
        current: 4,
        tone: 'exception',
        halted: true,
        exception: 'Delivery attempt failed',
      };
    case 'RETURNED':
      return { current: 4, tone: 'muted', halted: true, exception: 'Returning to merchant' };
    case 'CANCELLED':
      return { current: -1, tone: 'muted', halted: true, exception: 'Order cancelled' };
    case 'PENDING':
    default:
      return { current: 0, tone: 'normal', halted: false };
  }
}

function toneFor(state: StageState, tone: ProgressTone): IconTone {
  if (state === 'complete') return ICON_TONE.completed;
  if (state === 'future') return ICON_TONE.future;
  if (tone === 'exception') return ICON_TONE.exception;
  if (tone === 'delivered') return ICON_TONE.delivered;
  if (tone === 'muted') return ICON_TONE.completed;
  return ICON_TONE.active;
}

function labelTone(state: StageState, tone: ProgressTone): string {
  if (state === 'future') return 'text-ink/35';
  if (state === 'complete') return 'text-ink-muted';
  if (tone === 'exception') return 'text-signal-dark';
  if (tone === 'delivered') return 'text-delivery-dark';
  if (tone === 'muted') return 'text-ink-muted';
  return 'text-ink';
}

function nodeTone(state: StageState, tone: ProgressTone): string {
  if (state === 'future') return 'border-ink/15 bg-white text-ink/30';
  if (state === 'complete') return 'border-ink/25 bg-fog-deep text-ink-muted';
  if (tone === 'exception') return 'border-signal bg-signal text-white';
  if (tone === 'delivered') return 'border-delivery bg-delivery text-white';
  if (tone === 'muted') return 'border-ink/30 bg-ink/10 text-ink-muted';
  return 'border-route bg-route text-white';
}

function ringTone(tone: ProgressTone): string {
  if (tone === 'exception') return 'border-signal/45';
  if (tone === 'delivered') return 'border-delivery/45';
  if (tone === 'muted') return 'border-ink/20';
  return 'border-route/40';
}

// Only the current stage carries colour. Completed and future rails stay grey.
function connectorTone(): string {
  return 'border-ink/20';
}

function CheckMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 11 11"
      fill="none"
      aria-hidden="true"
      className={cn('h-[10px] w-[10px]', className)}
    >
      <path
        d="M2.1 5.7 4.3 8 8.9 3.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StageNode({
  state,
  tone,
  compact,
  className,
}: {
  state: StageState;
  tone: ProgressTone;
  compact: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-check={state === 'future' ? undefined : 'true'}
      className={cn(
        'relative z-10 flex items-center justify-center rounded-full border-2',
        compact ? 'h-[18px] w-[18px]' : 'h-[22px] w-[22px]',
        nodeTone(state, tone),
        className,
      )}
    >
      {state === 'future' ? (
        <span className="h-1 w-1 rounded-full bg-current" />
      ) : (
        <CheckMark className={compact ? 'h-[8px] w-[8px]' : undefined} />
      )}
      {state === 'current' && (
        <span
          data-ring
          className={cn(
            'pointer-events-none absolute -inset-1 rounded-full border',
            ringTone(tone),
          )}
        />
      )}
    </span>
  );
}

/**
 * Horizontal lifecycle track on desktop, vertical stepper on mobile.
 * Exceptions (FAILED / RETURNED / CANCELLED) reuse the five approved stages.
 */
export function OrderTimeline({
  status,
  compact = false,
  className,
  trackingNo,
}: {
  status: ParcelStatus;
  compact?: boolean;
  className?: string;
  trackingNo?: string;
}) {
  const rootRef = useRef<HTMLElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const progress = progressOf(status);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const nodes = root.querySelectorAll<HTMLElement>('[data-check]');
    const rings = root.querySelectorAll<HTMLElement>('[data-ring]');
    const horizontal = root.querySelectorAll<HTMLElement>('[data-connector="h"]');
    const vertical = root.querySelectorAll<HTMLElement>('[data-connector="v"]');
    const activeIcon = root.querySelector<HTMLElement>('[data-active-icon]');

    if (reduced) {
      for (const el of [...nodes, ...rings]) {
        gsap.set(el, { clearProps: 'transform,opacity' });
      }
      for (const el of [...horizontal, ...vertical]) {
        gsap.set(el, { clearProps: 'transform,opacity' });
      }
      if (activeIcon) gsap.set(activeIcon, { clearProps: 'transform' });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        horizontal,
        { scaleX: 0, opacity: 0.2, transformOrigin: 'left center' },
        { scaleX: 1, opacity: 1, duration: 0.55, ease: 'power2.out', stagger: 0.06 },
      );
      gsap.fromTo(
        vertical,
        { scaleY: 0, opacity: 0.2, transformOrigin: 'top center' },
        { scaleY: 1, opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.06 },
      );
      gsap.fromTo(
        nodes,
        { scale: 0.25, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.45,
          ease: 'back.out(2.6)',
          stagger: 0.07,
          delay: 0.12,
        },
      );
      gsap.fromTo(rings, { scale: 0.7, opacity: 0.9 }, { scale: 1, opacity: 1, duration: 0.5 });

      if (activeIcon && !progress.halted) {
        gsap.to(activeIcon, {
          y: -3,
          duration: 1.8,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          delay: 0.45,
        });
      }
    }, root);

    return () => ctx.revert();
  }, [status, reduced, progress.halted]);

  const compactIcon = compact ? 'h-10 w-10' : 'h-12 w-12 sm:h-[54px] sm:w-[54px]';
  const isLastIndex = STAGES.length - 1;

  return (
    <nav
      ref={rootRef}
      aria-label={trackingNo ? `Order lifecycle for ${trackingNo}` : 'Order lifecycle'}
      className={cn('w-full', className)}
    >
      <ol className="flex flex-col sm:flex-row sm:items-start">
        {STAGES.map((stage, index) => {
          const state: StageState =
            progress.current < 0 || index > progress.current
              ? 'future'
              : index === progress.current
                ? 'current'
                : 'complete';
          const isCurrent = state === 'current';
          const isLast = index === isLastIndex;
          const connector = connectorTone();

          return (
            <li
              key={stage}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'relative flex gap-3.5 pb-6 last:pb-0',
                'sm:flex-1 sm:flex-col sm:items-center sm:gap-0 sm:pb-0',
                compact && 'gap-3 pb-5 last:pb-0',
              )}
            >
              {/* mobile rail: node + dashed drop line */}
              <div className="relative w-7 shrink-0 sm:hidden">
                <span className="flex h-[22px] w-7 items-center justify-center">
                  <StageNode state={state} tone={progress.tone} compact={compact} />
                </span>
                {!isLast && (
                  <span
                    aria-hidden="true"
                    data-connector="v"
                    className={cn(
                      'absolute left-1/2 top-[22px] -bottom-6 w-0 -translate-x-1/2 border-l border-dashed',
                      connector,
                    )}
                  />
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col items-start sm:items-center">
                <span
                  data-active-icon={isCurrent ? 'true' : undefined}
                  className={cn('inline-flex shrink-0 items-center justify-center', compactIcon)}
                >
                  <StageIcon stage={stage} tone={toneFor(state, progress.tone)} />
                </span>

                {/* desktop rail: node riding a dashed connector */}
                <div className="relative hidden w-full items-center justify-center py-2 sm:flex">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      data-connector="h"
                      className={cn(
                        'absolute left-1/2 top-1/2 w-full -translate-y-1/2 border-t border-dashed',
                        connector,
                      )}
                    />
                  )}
                  <StageNode state={state} tone={progress.tone} compact={compact} />
                </div>

                <p
                  className={cn(
                    'min-w-0 max-w-full text-[12.5px] font-medium leading-snug sm:mt-2 sm:max-w-[8.5rem] sm:text-center sm:text-[11.5px] sm:leading-tight',
                    labelTone(state, progress.tone),
                    compact && 'text-[11px] sm:text-[10.5px]',
                  )}
                >
                  <span className="sr-only">
                    {state === 'complete'
                      ? 'Completed stage: '
                      : isCurrent
                        ? 'Current stage: '
                        : 'Not reached yet: '}
                  </span>
                  {STAGE_LABEL[stage] ?? stage}
                  {isCurrent && progress.exception ? (
                    <span className="sr-only"> — {progress.exception}</span>
                  ) : null}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {progress.exception ? (
        compact ? (
          <p className="sr-only">{progress.exception}</p>
        ) : (
          <p
            role="status"
            className={cn(
              'mt-5 flex items-center gap-2 border-t border-dashed pt-3 text-[12px] font-medium sm:mt-6',
              progress.tone === 'exception'
                ? 'border-signal/35 text-signal-dark'
                : 'border-ink/15 text-ink-muted',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                progress.tone === 'exception' ? 'bg-signal' : 'bg-ink/35',
              )}
            />
            {progress.exception}
          </p>
        )
      ) : null}
    </nav>
  );
}
