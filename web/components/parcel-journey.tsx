'use client';

import type { ReactNode } from 'react';

import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { StatusBadge } from '@/components/status-badge';
import { statusMeta } from '@/lib/status';
import type { ParcelStatus } from '@/lib/types';

const FOG = '#F4F7F5';
const INK = '#0C1B2A';
const ROUTE = '#1457FF';
const SIGNAL = '#F0642D';
const DELIVERY = '#38C08B';

const MONO = 'var(--font-plex-mono), monospace';

function SceneLabel({
  x,
  y,
  children,
  anchor = 'start',
  color = FOG,
  opacity = 0.34,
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

function NodeDot({
  x,
  y,
  color = ROUTE,
  pulse = false,
}: {
  x: number;
  y: number;
  color?: string;
  pulse?: boolean;
}) {
  return (
    <g>
      <circle cx={x} cy={y} r="4" fill={color} />
      <circle
        cx={x}
        cy={y}
        r="10"
        stroke={color}
        strokeOpacity="0.28"
        className={pulse ? 'animate-signal-pulse' : undefined}
        style={pulse ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
      />
    </g>
  );
}

function Depot() {
  return (
    <g>
      <path
        d="M 36 158 V 108 L 78 74 L 120 108 V 158"
        fill="rgba(244,247,245,0.035)"
        stroke={FOG}
        strokeOpacity="0.42"
        strokeWidth="1.4"
      />
      <path d="M 29 111 H 127" stroke={FOG} strokeOpacity="0.32" strokeWidth="1" />
      <path d="M 46 116 H 67 V 158 H 46 Z" fill="rgba(244,247,245,0.05)" stroke={FOG} strokeOpacity="0.24" />
      <path d="M 89 116 H 110 V 158 H 89 Z" fill="rgba(244,247,245,0.05)" stroke={FOG} strokeOpacity="0.24" />
      <path d="M 78 90 V 158" stroke={FOG} strokeOpacity="0.16" />
      <path d="M 54 126 H 59 M 97 126 H 102" stroke={SIGNAL} strokeWidth="1.6" />
      <SceneLabel x="78" y="174" anchor="middle">
        DISPATCH DEPOT
      </SceneLabel>
    </g>
  );
}

function Doorstep() {
  return (
    <g>
      <rect
        x="522"
        y="62"
        width="112"
        height="126"
        fill="rgba(244,247,245,0.025)"
        stroke={FOG}
        strokeOpacity="0.4"
        strokeWidth="1.3"
      />
      <rect
        x="536"
        y="76"
        width="84"
        height="112"
        fill="rgba(244,247,245,0.035)"
        stroke={FOG}
        strokeOpacity="0.26"
      />
      <path d="M 578 76 V 188" stroke={FOG} strokeOpacity="0.18" />
      <path d="M 545 86 H 569 M 587 86 H 611" stroke={FOG} strokeOpacity="0.22" />
      <circle cx="608" cy="136" r="2.6" fill={SIGNAL} />
      <path
        d="M 506 188 H 648 M 496 198 H 658 M 486 208 H 668"
        stroke={FOG}
        strokeOpacity="0.2"
        strokeWidth="1.2"
      />
      <SceneLabel x="578" y="226" anchor="middle">
        DELIVERY DOORSTEP
      </SceneLabel>
    </g>
  );
}

function ParcelBox({ tint = ROUTE }: { tint?: string }) {
  return (
    <g>
      <rect x="-24" y="-20" width="48" height="40" fill={FOG} />
      <path d="M -24 -20 L 0 -7 L 24 -20" fill="none" stroke={INK} strokeOpacity="0.28" />
      <path d="M 0 -7 V 20" stroke={INK} strokeOpacity="0.24" />
      <rect x="-21" y="-2" width="17" height="5" fill={tint} />
      <path
        d="M -19 4 V 15 M -16 4 V 15 M -13 4 V 15 M -10 4 V 15 M -7 4 V 12"
        stroke={INK}
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
      <path d="M 8 3 H 19 M 8 7 H 16" stroke={INK} strokeOpacity="0.22" />
    </g>
  );
}

function Van({ reduced, spin = false }: { reduced: boolean; spin?: boolean }) {
  return (
    <g>
      <ellipse cx="0" cy="17" rx="66" ry="5" fill="#000000" opacity="0.22" />
      <rect x="-60" y="-38" width="76" height="42" rx="3" fill={FOG} />
      <path d="M 16 -24 H 35 L 48 -11 V 4 H 16 Z" fill="#DDE5E1" stroke={FOG} strokeWidth="2" />
      <rect x="32" y="-19" width="11" height="9" rx="1" fill={INK} opacity="0.8" />
      <rect x="-60" y="-18" width="76" height="5" fill={ROUTE} />
      <rect x="-50" y="-32" width="21" height="9" rx="1" fill={INK} opacity="0.1" />
      <path d="M -47 -27 H -34 M -47 -23 H -40" stroke={INK} strokeOpacity="0.35" />
      <path d="M 37 -9 H 46" stroke={SIGNAL} strokeWidth="2.4" />
      <path
        d="M 30 -37 H 38"
        stroke={SIGNAL}
        strokeWidth="1.4"
        className={reduced ? undefined : 'animate-pulse'}
      />
      <g transform="translate(-34 7)">
        <circle r="10" fill={INK} stroke={FOG} strokeOpacity="0.35" />
        <g className={spin ? 'journey-wheel' : undefined}>
          <path d="M -5 0 H 5 M 0 -5 V 5 M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5" stroke={FOG} strokeWidth="1" />
        </g>
      </g>
      <g transform="translate(28 7)">
        <circle r="10" fill={INK} stroke={FOG} strokeOpacity="0.35" />
        <g className={spin ? 'journey-wheel' : undefined}>
          <path d="M -5 0 H 5 M 0 -5 V 5 M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5" stroke={FOG} strokeWidth="1" />
        </g>
      </g>
    </g>
  );
}

function RoadBase({ animated = false }: { animated?: boolean }) {
  return (
    <g>
      <path d="M 44 188 H 636" stroke={FOG} strokeOpacity="0.2" strokeWidth="1" />
      <path
        d="M 44 188 H 636"
        stroke={FOG}
        strokeOpacity="0.28"
        strokeWidth="2"
        strokeDasharray="2 14"
        className={animated ? 'journey-road-dash' : undefined}
      />
    </g>
  );
}

function OutForDeliveryScene({ reduced }: { reduced: boolean }) {
  const route = 'M 84 168 C 200 168 250 158 350 158 C 456 158 520 166 600 166';
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <RoadBase animated />
      <Depot />
      <path
        d={route}
        fill="none"
        stroke={ROUTE}
        strokeOpacity="0.65"
        strokeWidth="2.2"
        strokeDasharray="3 10"
        className="journey-road-dash"
      />
      <NodeDot x={84} y={168} color={ROUTE} />
      <NodeDot x={600} y={166} color={SIGNAL} pulse />
      <SceneLabel x="600" y="146" anchor="end">
        LAST MILE
      </SceneLabel>

      <g>
        {reduced ? (
          <g transform="translate(84 168)">
            <Van reduced spin={false} />
          </g>
        ) : (
          <>
            <animateMotion dur="6.5s" repeatCount="indefinite" path={route} rotate="0" />
            <g transform="translate(0 0)">
              <Van reduced={false} spin />
            </g>
          </>
        )}
      </g>
    </svg>
  );
}

function DeliveredScene() {
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <RoadBase />
      <path
        d="M 78 156 C 220 156 300 136 506 170"
        fill="none"
        stroke={DELIVERY}
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeDasharray="2 10"
      />
      <Depot />
      <Doorstep />
      <g transform="translate(556 158)">
        <g className="journey-parcel-settle">
          <ParcelBox tint={DELIVERY} />
        </g>
      </g>
      <g transform="translate(604 94)">
        <g className="journey-stamp">
          <circle r="31" fill="rgba(56,192,139,0.1)" stroke={DELIVERY} strokeWidth="2" />
          <circle r="25" fill="none" stroke={DELIVERY} strokeOpacity="0.35" />
          <path
            d="M -10 1 L -2 10 L 12 -7"
            fill="none"
            stroke={DELIVERY}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="0"
            y="21"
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

    </svg>
  );
}

function PendingScene() {
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <RoadBase />
      <Depot />
      <path
        d="M 128 156 C 230 156 290 140 360 140"
        fill="none"
        stroke={FOG}
        strokeOpacity="0.28"
        strokeWidth="1.8"
        strokeDasharray="2 8"
      />
      <g transform="translate(150 124)">
        <ParcelBox tint={ROUTE} />
      </g>
      <g transform="translate(150 146)">
        <rect x="-28" y="16" width="56" height="12" fill={FOG} opacity="0.06" />
      </g>
      <g transform="translate(418 126)">
        <circle r="27" fill="rgba(244,247,245,0.03)" stroke={FOG} strokeOpacity="0.3" />
        <path d="M 0 -13 V 2 L 10 8" fill="none" stroke={FOG} strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
        <circle r="2.2" fill={SIGNAL} />
      </g>
      <SceneLabel x="418" y="172" anchor="middle">
        AWAITING RELEASE
      </SceneLabel>
      <NodeDot x={78} y={156} color={ROUTE} />
      <SceneLabel x="78" y="232" anchor="middle">
        BATCH QUEUED
      </SceneLabel>
    </svg>
  );
}

function PickedUpScene() {
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <RoadBase />
      <Depot />
      <path
        d="M 74 156 C 170 156 180 120 300 120 C 430 120 500 150 612 150"
        fill="none"
        stroke={ROUTE}
        strokeOpacity="0.4"
        strokeWidth="2"
        strokeDasharray="3 8"
      />
      <g transform="translate(356 148)">
        <Van reduced spin={false} />
      </g>
      <g transform="translate(300 90)">
        <circle r="14" fill="rgba(20,87,255,0.14)" stroke={ROUTE} strokeOpacity="0.5" />
        <path d="M -5 0 L -1 5 L 6 -4" fill="none" stroke={FOG} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <NodeDot x={78} y={156} color={ROUTE} />
      <SceneLabel x="356" y="216" anchor="middle" color={ROUTE} opacity={0.7}>
        MERCHANT COLLECTION
      </SceneLabel>
    </svg>
  );
}

function FailedScene() {
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <RoadBase />
      <Depot />
      <Doorstep />
      <path
        d="M 120 156 C 250 156 320 128 410 142"
        fill="none"
        stroke={SIGNAL}
        strokeOpacity="0.5"
        strokeWidth="2"
        strokeDasharray="2 8"
      />
      <g transform="translate(432 128)">
        <path d="M -14 -14 L 14 14 M 14 -14 L -14 14" stroke={SIGNAL} strokeWidth="2.4" strokeLinecap="round" />
        <circle r="27" fill="none" stroke={SIGNAL} strokeOpacity="0.35" />
      </g>
      <g transform="translate(556 158) rotate(-5)">
        <ParcelBox tint={SIGNAL} />
      </g>
      <g transform="translate(592 112)">
        <circle r="18" fill={INK} stroke={SIGNAL} strokeWidth="1.5" />
        <path d="M 0 -8 V 3" stroke={SIGNAL} strokeWidth="2.2" strokeLinecap="round" />
        <circle cy="8" r="1.8" fill={SIGNAL} />
      </g>
      <SceneLabel x="432" y="180" anchor="middle" color={SIGNAL} opacity={0.72}>
        ATTEMPT STOPPED
      </SceneLabel>
    </svg>
  );
}

function ReturnedScene() {
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <RoadBase />
      <Depot />
      <path
        d="M 556 156 C 470 110 280 92 150 128 C 110 139 96 146 88 154"
        fill="none"
        stroke={FOG}
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeDasharray="3 9"
      />
      <path d="M 88 154 L 102 146 M 88 154 L 103 161" stroke={FOG} strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(322 106) rotate(-8)">
        <ParcelBox tint={SIGNAL} />
      </g>
      <g transform="translate(418 216)">
        <rect x="-44" y="-13" width="88" height="26" fill="rgba(244,247,245,0.04)" stroke={FOG} strokeOpacity="0.16" />
        <text x="0" y="3" textAnchor="middle" fill={FOG} fillOpacity="0.5" fontFamily={MONO} fontSize="7" letterSpacing="1.5">
          BACK TO MERCHANT
        </text>
      </g>
      <NodeDot x={78} y={156} color={SIGNAL} pulse />
    </svg>
  );
}

function CancelledScene() {
  return (
    <svg viewBox="0 0 680 240" className="h-full w-full" aria-hidden="true">
      <path d="M 44 188 H 636" stroke={FOG} strokeOpacity="0.14" strokeWidth="1.4" strokeDasharray="2 12" />
      <Depot />
      <g opacity="0.55">
        <path
          d="M 132 156 C 250 156 350 132 436 132"
          fill="none"
          stroke={FOG}
          strokeOpacity="0.24"
          strokeWidth="1.8"
          strokeDasharray="2 9"
        />
        <g transform="translate(470 132) rotate(-4)">
          <ParcelBox tint={INK} />
        </g>
        <path d="M 438 100 L 502 164" stroke={SIGNAL} strokeOpacity="0.7" strokeWidth="1.8" />
      </g>
      <SceneLabel x="470" y="176" anchor="middle" color={SIGNAL} opacity={0.6}>
        WAYBILL VOID
      </SceneLabel>
      <g transform="translate(580 104)">
        <rect x="-58" y="-26" width="116" height="52" fill="none" stroke={FOG} strokeOpacity="0.18" strokeDasharray="3 5" />
        <text x="0" y="3" textAnchor="middle" fill={FOG} fillOpacity="0.4" fontFamily={MONO} fontSize="7" letterSpacing="1.6">
          NOT DISPATCHED
        </text>
      </g>
    </svg>
  );
}

// CONCEPT: Journey scenes are hand-built SVG line art; SMIL and CSS motion stop for reduced-motion users.
export function ParcelJourney({
  status,
  trackingNo,
}: {
  status: ParcelStatus;
  trackingNo?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const meta = statusMeta(status);

  let scene: ReactNode;
  switch (status) {
    case 'OUT_FOR_DELIVERY':
      scene = <OutForDeliveryScene reduced={reduced} />;
      break;
    case 'DELIVERED':
      scene = <DeliveredScene />;
      break;
    case 'PICKED_UP':
      scene = <PickedUpScene />;
      break;
    case 'FAILED':
      scene = <FailedScene />;
      break;
    case 'RETURNED':
      scene = <ReturnedScene />;
      break;
    case 'CANCELLED':
      scene = <CancelledScene />;
      break;
    case 'PENDING':
    default:
      scene = <PendingScene />;
      break;
  }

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
        <div className="relative h-[218px] sm:h-[258px]">{scene}</div>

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
          <StatusBadge
            status={status}
            className="border-fog/20 bg-fog/[0.08] text-fog"
          />
        </div>
      </div>
    </article>
  );
}
