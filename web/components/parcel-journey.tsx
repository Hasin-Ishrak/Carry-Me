'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

import { StatusBadge } from '@/components/status-badge';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { statusMeta } from '@/lib/status';
import type { ParcelStatus } from '@/lib/types';

const FOG = '#F4F7F5';
const INK = '#0C1B2A';
const ROUTE = '#B83A2E';
const SIGNAL = '#F0642D';
const DELIVERY = '#38C08B';
const TAN = '#E8C89A';
const TAN_DARK = '#D9B77F';

const MONO = 'var(--font-plex-mono), monospace';

/** Where the parcel sits in the shared scene, per lifecycle status. */
const BOX_POSE: Record<
  ParcelStatus,
  { x: number; y: number; rotate: number; scale: number }
> = {
  PENDING: { x: 104, y: 132, rotate: 0, scale: 1 },
  APPROVED: { x: 104, y: 130, rotate: 0, scale: 1.06 },
  ASSIGNED: { x: 104, y: 130, rotate: 0, scale: 1.06 },
  PICKED_UP: { x: 268, y: 148, rotate: 0, scale: 0.8 },
  OUT_FOR_DELIVERY: { x: 347, y: 150, rotate: -3, scale: 0.8 },
  DELIVERED: { x: 566, y: 178, rotate: -4, scale: 1 },
  FAILED: { x: 566, y: 180, rotate: 7, scale: 0.96 },
  RETURNED: { x: 300, y: 150, rotate: -6, scale: 0.9 },
  CANCELLED: { x: 104, y: 132, rotate: 0, scale: 1 },
};

function SceneLabel({
  x,
  y,
  children,
  anchor = 'start',
  color = FOG,
  opacity = 0.32,
}: {
  x: number | string;
  y: number | string;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  opacity?: number;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fill={color}
      fillOpacity={opacity}
      fontFamily={MONO}
      fontSize="7.5"
      letterSpacing="2"
    >
      {children}
    </text>
  );
}

function Wheel({ r = 11 }: { r?: number }) {
  const spoke = r * 0.55;
  return (
    <g>
      <circle r={r} fill="#0A131D" stroke={FOG} strokeOpacity="0.3" strokeWidth="1.4" />
      <g data-wheel>
        <path
          d={`M${-spoke} 0 H${spoke} M0 ${-spoke} V${spoke}`}
          stroke={FOG}
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <circle r={r * 0.26} fill={FOG} fillOpacity="0.35" />
      </g>
    </g>
  );
}

/** Merchant shelf: the parcel is stored and released here. */
function MerchantShelf() {
  return (
    <g>
      <rect
        x="46"
        y="92"
        width="106"
        height="58"
        rx="3"
        fill="rgba(244,247,245,0.028)"
        stroke={FOG}
        strokeOpacity="0.14"
      />
      <path d="M46 118H152" stroke={FOG} strokeOpacity="0.12" />
      {/* back-shelf stock */}
      <rect x="56" y="104" width="20" height="14" rx="1.5" fill={FOG} fillOpacity="0.06" stroke={FOG} strokeOpacity="0.14" />
      <rect x="84" y="100" width="16" height="18" rx="1.5" fill={FOG} fillOpacity="0.05" stroke={FOG} strokeOpacity="0.12" />
      <rect x="112" y="106" width="26" height="12" rx="1.5" fill={FOG} fillOpacity="0.04" stroke={FOG} strokeOpacity="0.1" />
      {/* counter */}
      <path d="M40 150H158" stroke={FOG} strokeOpacity="0.34" strokeWidth="2" strokeLinecap="round" />
      <rect x="46" y="150" width="106" height="42" fill="rgba(244,247,245,0.035)" stroke={FOG} strokeOpacity="0.12" />
      <path d="M46 168H152" stroke={FOG} strokeOpacity="0.1" />
      <path d="M60 160H82M60 176H74" stroke={FOG} strokeOpacity="0.14" strokeWidth="2" strokeLinecap="round" />
      <circle cx="132" cy="176" r="2.4" fill={SIGNAL} fillOpacity="0.7" />
      <SceneLabel x="99" y="222" anchor="middle">
        MERCHANT
      </SceneLabel>
    </g>
  );
}

/** Neutral last-mile road: the same band for every status. */
function RouteTrack() {
  return (
    <g>
      <path
        d="M158 178C240 158 320 194 420 176S506 172 528 178"
        fill="none"
        stroke={FOG}
        strokeOpacity="0.13"
        strokeWidth="1.6"
      />
      <path
        data-route-dash
        d="M158 178C240 158 320 194 420 176S506 172 528 178"
        fill="none"
        stroke={ROUTE}
        strokeOpacity="0.55"
        strokeWidth="2.2"
        strokeDasharray="3 11"
      />
      <circle cx="158" cy="178" r="4" fill={ROUTE} />
      <circle cx="158" cy="178" r="9" fill="none" stroke={ROUTE} strokeOpacity="0.22" />
      <circle cx="528" cy="178" r="4" fill={SIGNAL} />
      <circle cx="528" cy="178" r="9" fill="none" stroke={SIGNAL} strokeOpacity="0.22" />
      <SceneLabel x="342" y="212" anchor="middle">
        LAST MILE
      </SceneLabel>
    </g>
  );
}

/** Delivery address: the fixed destination for every status. */
function Doorstep() {
  return (
    <g>
      <rect
        x="556"
        y="86"
        width="76"
        height="106"
        rx="2.5"
        fill="rgba(244,247,245,0.03)"
        stroke={FOG}
        strokeOpacity="0.3"
        strokeWidth="1.4"
      />
      <rect
        x="565"
        y="95"
        width="58"
        height="97"
        fill="rgba(244,247,245,0.045)"
        stroke={FOG}
        strokeOpacity="0.16"
      />
      <path d="M594 95V192" stroke={FOG} strokeOpacity="0.12" />
      <path d="M572 108H586M602 108H616" stroke={FOG} strokeOpacity="0.2" strokeWidth="1.6" />
      <circle cx="612" cy="146" r="2.6" fill={SIGNAL} />
      <path d="M540 196H648" stroke={FOG} strokeOpacity="0.3" strokeWidth="1.4" />
      <path d="M530 206H658" stroke={FOG} strokeOpacity="0.16" strokeWidth="1.4" />
      <SceneLabel x="594" y="226" anchor="middle">
        DOORSTEP
      </SceneLabel>
    </g>
  );
}

/** Cargo truck used for the pickup leg. */
function CargoTruck() {
  return (
    <g transform="translate(300 150)">
      <ellipse cx="-16" cy="40" rx="72" ry="5" fill="#000000" opacity="0.22" />
      <rect
        x="-72"
        y="-26"
        width="80"
        height="48"
        rx="3"
        fill="#16293C"
        stroke={FOG}
        strokeOpacity="0.26"
        strokeWidth="1.6"
      />
      <rect x="-66" y="-20" width="68" height="36" rx="2" fill="rgba(244,247,245,0.05)" />
      <path
        d="M8 -26H30L46 -8V22H8Z"
        fill="#1B3550"
        stroke={FOG}
        strokeOpacity="0.3"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M13 -18H29L38 -6H13Z" fill="#0B1826" stroke={FOG} strokeOpacity="0.2" />
      <path d="M-72 22H48" stroke="#0B1826" strokeWidth="4" />
      <g transform="translate(-50 28)">
        <Wheel />
      </g>
      <g transform="translate(34 28)">
        <Wheel />
      </g>
      <circle cx="44" cy="10" r="2.6" fill={SIGNAL} />
      <path d="M-72 6H-66" stroke={FOG} strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

/** Last-mile scooter used once the parcel leaves the truck. */
function DeliveryScooter() {
  return (
    <g transform="translate(392 152)">
      <ellipse cx="0" cy="42" rx="62" ry="4.5" fill="#000000" opacity="0.2" />
      <path d="M-62 12H-28" stroke={FOG} strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M-30 12V20" stroke={FOG} strokeOpacity="0.28" strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(-40 26)">
        <Wheel r={12} />
      </g>
      <g transform="translate(38 26)">
        <Wheel r={12} />
      </g>
      <path
        d="M-40 26L-16 8H6"
        stroke={FOG}
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M38 26L26 2" stroke={FOG} strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
      <path d="M-16 8H12" stroke={ROUTE} strokeWidth="4" strokeLinecap="round" />
      <path d="M14 -12H36" stroke={FOG} strokeOpacity="0.8" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14 -12L20 -20" stroke={FOG} strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
      <circle cx="33" cy="-4" r="3.2" fill={SIGNAL} />
      <path
        d="M-84 4H-70M-80 -8H-66"
        stroke={ROUTE}
        strokeOpacity="0.5"
        strokeWidth="2"
        strokeDasharray="6 6"
        strokeLinecap="round"
      />
    </g>
  );
}

/** Receiving hands for the handover. */
function ReceivingHands() {
  return (
    <g data-hands transform="translate(566 176)">
      <path
        d="M-46 26C-46 12 -37 4 -25 4H-4V26Z"
        fill={FOG}
        fillOpacity="0.2"
        stroke={FOG}
        strokeOpacity="0.4"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M4 26V4H25C37 4 46 12 46 26Z"
        fill={FOG}
        fillOpacity="0.2"
        stroke={FOG}
        strokeOpacity="0.4"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M-16 4V-2M-8 4V-3M8 4V-3M16 4V-2"
        stroke={FOG}
        strokeOpacity="0.45"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path d="M-46 26H-28M28 26H46" stroke={SIGNAL} strokeWidth="3" strokeLinecap="round" strokeOpacity="0.7" />
    </g>
  );
}

/** The single protagonist: a tan parcel with tape, label and barcode. */
function ParcelBox() {
  return (
    <g>
      <ellipse cx="0" cy="20" rx="27" ry="4.5" fill="#000000" opacity="0.3" />
      <rect
        x="-23"
        y="-18"
        width="46"
        height="36"
        rx="2.5"
        fill={TAN}
        stroke={INK}
        strokeWidth="1.8"
      />
      <path d="M-23 -11H23" stroke={INK} strokeWidth="1" opacity="0.2" />
      <rect x="-4.5" y="-18" width="9" height="36" fill={TAN_DARK} opacity="0.9" />
      <path d="M-4.5 -18V18M4.5 -18V18" stroke={INK} strokeWidth="0.8" opacity="0.22" />
      <rect x="-20" y="1" width="13" height="10" rx="1.2" fill={FOG} opacity="0.92" />
      <path d="M-18 4.5H-10M-18 7.5H-13.5" stroke={INK} strokeWidth="0.9" opacity="0.45" />
      <path
        d="M7 -12V-5M9.6 -12V-7M12.2 -12V-5M14.8 -12V-8"
        stroke={INK}
        strokeWidth="1.2"
        opacity="0.55"
      />
      <path d="M-23 -18V18" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.4" />
    </g>
  );
}

function ReadyTag() {
  return (
    <g transform="translate(132 97)">
      <rect x="-27" y="-10" width="54" height="20" rx="3" fill={ROUTE} />
      <path d="M-27 10L-21 18L-15 10Z" fill={ROUTE} />
      <text
        x="0"
        y="3.5"
        textAnchor="middle"
        fill={FOG}
        fontFamily={MONO}
        fontSize="7.5"
        letterSpacing="1.6"
      >
        READY
      </text>
    </g>
  );
}

function WarningMarker() {
  return (
    <g data-marker transform="translate(614 120)">
      <circle r="21" fill="none" stroke={SIGNAL} strokeOpacity="0.3" strokeDasharray="3 5" />
      <circle r="13" fill={INK} stroke={SIGNAL} strokeWidth="1.6" />
      <path d="M0 -6V2" stroke={SIGNAL} strokeWidth="2.2" strokeLinecap="round" />
      <circle cy="5.6" r="1.6" fill={SIGNAL} />
    </g>
  );
}

function ReturnArrow() {
  return (
    <g>
      <path
        d="M462 142C392 112 300 108 214 132"
        fill="none"
        stroke={FOG}
        strokeOpacity="0.4"
        strokeWidth="2"
        strokeDasharray="4 9"
      />
      <path
        d="M214 132L228 124M214 132L228 140"
        fill="none"
        stroke={FOG}
        strokeOpacity="0.6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <SceneLabel x="330" y="104" anchor="middle" opacity={0.45}>
        BACK TO MERCHANT
      </SceneLabel>
    </g>
  );
}

function CancelledCross() {
  return (
    <g transform="translate(104 132)" stroke={SIGNAL} strokeLinecap="round">
      <path d="M-30 -24L30 24M30 -24L-30 24" strokeWidth="2.4" strokeOpacity="0.85" />
      <rect
        x="-38"
        y="-32"
        width="76"
        height="64"
        rx="4"
        fill="none"
        stroke={FOG}
        strokeOpacity="0.18"
        strokeDasharray="4 6"
        strokeWidth="1.2"
      />
    </g>
  );
}

function DeliveredStamp() {
  return (
    <g transform="translate(462 86)">
      <g data-stamp>
        <g transform="rotate(-8)">
          <circle r="30" fill="rgba(56,192,139,0.12)" stroke={DELIVERY} strokeWidth="2" />
          <circle r="24" fill="none" stroke={DELIVERY} strokeOpacity="0.35" />
          <path
            d="M-9 1L-2 9L11 -8"
            fill="none"
            stroke={DELIVERY}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="0"
            y="19"
            textAnchor="middle"
            fill={DELIVERY}
            fontFamily={MONO}
            fontSize="6"
            letterSpacing="1.4"
          >
            DELIVERED
          </text>
        </g>
      </g>
    </g>
  );
}

function JourneyScene({ status }: { status: ParcelStatus }) {
  const pose = BOX_POSE[status] ?? BOX_POSE.PENDING;

  return (
    <svg
      viewBox="0 0 680 260"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* atmosphere */}
      <ellipse cx="486" cy="70" rx="190" ry="86" fill={ROUTE} opacity="0.07" />
      <ellipse cx="120" cy="60" rx="120" ry="70" fill={FOG} opacity="0.035" />
      <path d="M32 196H648" stroke={FOG} strokeOpacity="0.16" strokeWidth="1" />
      <path
        d="M20 208H660"
        stroke={FOG}
        strokeOpacity="0.08"
        strokeWidth="1"
        strokeDasharray="2 16"
      />

      <MerchantShelf />
      <RouteTrack />
      <Doorstep />

      {status === 'APPROVED' && (
        <>
          <circle cx="104" cy="130" r="42" fill={ROUTE} opacity="0.14" />
          <circle cx="104" cy="130" r="30" fill={ROUTE} opacity="0.1" />
        </>
      )}

      {status === 'ASSIGNED' && (
        <>
          <circle cx="104" cy="130" r="42" fill={SIGNAL} opacity="0.16" />
          <circle cx="104" cy="130" r="30" fill={SIGNAL} opacity="0.1" />
        </>
      )}

      {status === 'PICKED_UP' && <CargoTruck />}
      {status === 'OUT_FOR_DELIVERY' && <DeliveryScooter />}
      {status === 'DELIVERED' && <ReceivingHands />}
      {status === 'RETURNED' && <ReturnArrow />}

      {/* protagonist */}
      <g data-box transform={`translate(${pose.x} ${pose.y})`}>
        <g transform={`rotate(${pose.rotate}) scale(${pose.scale})`}>
          <ParcelBox />
        </g>
      </g>

      {status === 'APPROVED' && <ReadyTag />}
      {status === 'ASSIGNED' && <ReadyTag />}
      {status === 'FAILED' && <WarningMarker />}
      {status === 'CANCELLED' && <CancelledCross />}
      {status === 'DELIVERED' && <DeliveredStamp />}
    </svg>
  );
}

// CONCEPT: one atmospheric depot-to-door scene; only the parcel moves, so every status
// reads as the same journey at a different point on the route.
export function ParcelJourney({
  status,
  trackingNo,
}: {
  status: ParcelStatus;
  trackingNo?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const meta = statusMeta(status);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const box = root.querySelector<SVGGElement>('[data-box]');
    const pose = BOX_POSE[status] ?? BOX_POSE.PENDING;

    if (reduced) {
      return;
    }

    const ctx = gsap.context(() => {
      if (box) {
        gsap.set(box, { x: pose.x, y: pose.y });
        gsap.fromTo(
          box,
          { y: pose.y - 30, opacity: 0 },
          { y: pose.y, opacity: 1, duration: 0.9, ease: 'power3.out' },
        );
        gsap.to(box, {
          y: pose.y - 4,
          duration: 2.2,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          delay: 1,
        });
      }

      const wheels = root.querySelectorAll<SVGGElement>('[data-wheel]');
      if (wheels.length) {
        gsap.to(wheels, {
          rotate: 360,
          duration: 1.15,
          repeat: -1,
          ease: 'none',
          transformOrigin: '50% 50%',
        });
      }

      const route = root.querySelector<SVGPathElement>('[data-route-dash]');
      if (route) {
        gsap.to(route, { strokeDashoffset: -28, duration: 1.2, repeat: -1, ease: 'none' });
      }

      const hands = root.querySelector<SVGGElement>('[data-hands]');
      if (hands) {
        gsap.fromTo(
          hands,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.7, ease: 'power2.out', delay: 0.15 },
        );
      }

      const stamp = root.querySelector<SVGGElement>('[data-stamp]');
      if (stamp) {
        gsap.fromTo(
          stamp,
          { scale: 1.9, rotate: -22, opacity: 0 },
          {
            scale: 1,
            rotate: 0,
            opacity: 1,
            duration: 0.7,
            ease: 'back.out(2.2)',
            delay: 0.5,
            transformOrigin: '50% 50%',
          },
        );
      }

      const marker = root.querySelector<SVGGElement>('[data-marker]');
      if (marker) {
        gsap.fromTo(
          marker,
          { scale: 0.5, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.55, ease: 'back.out(2.6)', delay: 0.45 },
        );
      }
    }, root);

    return () => ctx.revert();
  }, [status, reduced]);

  return (
    <article
      className="relative overflow-hidden border border-ink/15 bg-ink text-fog shadow-lift"
      aria-label={`Parcel journey. Current status: ${meta.label}. ${meta.description}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-10 h-64 w-64 rounded-full bg-route/15 blur-[90px]"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-fog/10 px-4 py-3 sm:px-5">
        <p className="eyebrow-light flex items-center gap-2">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-signal" />
          Parcel journey
        </p>
        <p
          translate="no"
          className="max-w-[55%] truncate font-mono text-[10px] tracking-[0.08em] text-fog/65"
        >
          {trackingNo ?? 'WAYBILL'}
        </p>
      </div>

      <div className="relative">
        <div aria-hidden="true" className="scene-grid absolute inset-0 opacity-80" />
        <div ref={rootRef} className="relative h-[236px] sm:h-[264px]">
          <JourneyScene status={status} />
        </div>

        <div className="relative flex flex-wrap items-end justify-between gap-4 border-t border-fog/10 px-4 py-4 sm:px-5 sm:py-5">
          <div className="min-w-0">
            <p className="eyebrow-light">Current status</p>
            <p className="mt-1.5 font-display text-[26px] font-semibold leading-none tracking-tight text-fog sm:text-[30px]">
              {meta.label}
            </p>
            <p className="mt-2 max-w-md text-[12px] leading-relaxed text-fog/65">
              {meta.description}
            </p>
          </div>
          <StatusBadge status={status} className="border-fog/20 bg-fog/[0.08] text-fog" />
        </div>
      </div>
    </article>
  );
}
