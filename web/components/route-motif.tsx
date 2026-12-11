'use client';

import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';

const ROUTE =
  'M 58 276 C 132 276 146 152 252 152 C 340 152 360 244 470 128';

export function RouteMotif({ className }: { className?: string }) {
  const reduced = usePrefersReducedMotion();

  return (
    <svg
      viewBox="0 0 560 340"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <pattern id="login-dots" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#F4F7F5" opacity="0.13" />
        </pattern>
        <linearGradient id="route-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1457FF" stopOpacity="0.15" />
          <stop offset="0.35" stopColor="#1457FF" />
          <stop offset="1" stopColor="#F0642D" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="560" height="340" fill="url(#login-dots)" />
      <path
        d="M 58 276 C 132 276 146 152 252 152 C 340 152 360 244 470 128"
        stroke="#F4F7F5"
        strokeOpacity="0.12"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d={ROUTE}
        stroke="url(#route-fade)"
        strokeWidth="2"
        strokeDasharray="5 7"
        strokeLinecap="round"
        className="animate-fade-up"
      />

      <g>
        <circle cx="58" cy="276" r="5" fill="#1457FF" />
        <circle cx="58" cy="276" r="12" stroke="#1457FF" strokeOpacity="0.3" />
        <text
          x="58"
          y="304"
          textAnchor="middle"
          fill="#F4F7F5"
          fillOpacity="0.45"
          fontFamily="var(--font-plex-mono), monospace"
          fontSize="8"
          letterSpacing="2"
        >
          INTAKE
        </text>
      </g>

      <g>
        <circle cx="252" cy="152" r="4" fill="#F4F7F5" fillOpacity="0.8" />
        <circle cx="252" cy="152" r="10" stroke="#F4F7F5" strokeOpacity="0.18" />
      </g>

      <g>
        <circle cx="470" cy="128" r="5" fill="#F0642D" />
        <circle
          cx="470"
          cy="128"
          r="13"
          stroke="#F0642D"
          strokeOpacity="0.45"
          className="animate-signal-pulse"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />
        <text
          x="470"
          y="156"
          textAnchor="middle"
          fill="#F4F7F5"
          fillOpacity="0.45"
          fontFamily="var(--font-plex-mono), monospace"
          fontSize="8"
          letterSpacing="2"
        >
          DOORSTEP
        </text>
      </g>

      {!reduced && (
        <g>
          <rect x="-13" y="-13" width="26" height="26" rx="1" fill="#F4F7F5" />
          <path d="M -13 -3 H 13" stroke="#1457FF" strokeWidth="3" />
          <path d="M -7 5 H 7" stroke="#0C1B2A" strokeOpacity="0.5" strokeWidth="1" />
          <path d="M -7 9 H 3" stroke="#0C1B2A" strokeOpacity="0.5" strokeWidth="1" />
          <animateMotion dur="9s" repeatCount="indefinite" path={ROUTE} rotate="0" />
        </g>
      )}
    </svg>
  );
}
