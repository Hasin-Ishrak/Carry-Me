import type { ReactElement, ReactNode } from 'react';

import type { ParcelStatus } from '@/lib/types';

export type MainStage =
  | 'PENDING'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED';

export interface IconTone {
  /** carton face */
  box: string;
  /** darker carton tape / shaded face */
  boxShade: string;
  /** paper label */
  tape: string;
  /** outlines and small details */
  ink: string;
  /** vehicle / highlight colour */
  accent: string;
  /** light surface used for windows, gloves, labels */
  panel: string;
}

// CONCEPT: one flat illustration set, three tones. Active carries the Carry Me palette,
// completed and future desaturate so the eye lands on the current stage.
export const ICON_TONE: Record<'active' | 'delivered' | 'exception' | 'completed' | 'future', IconTone> = {
  active: {
    box: '#E8C89A',
    boxShade: '#D9B77F',
    tape: '#F6E7CE',
    ink: '#0C1B2A',
    accent: '#B83A2E',
    panel: '#F4F7F5',
  },
  delivered: {
    box: '#E8C89A',
    boxShade: '#D9B77F',
    tape: '#F6E7CE',
    ink: '#0C1B2A',
    accent: '#38C08B',
    panel: '#F4F7F5',
  },
  exception: {
    box: '#F5D9C4',
    boxShade: '#E9B894',
    tape: '#FDEFE6',
    ink: '#3A1C10',
    accent: '#F0642D',
    panel: '#FDF4EE',
  },
  completed: {
    box: '#CBD5DB',
    boxShade: '#B4C1C9',
    tape: '#E3EAEE',
    ink: '#78889A',
    accent: '#93A1AC',
    panel: '#F4F7F5',
  },
  future: {
    box: '#E4EAEE',
    boxShade: '#D6DFE4',
    tape: '#EFF3F5',
    ink: '#BBC7CE',
    accent: '#CBD5DB',
    panel: '#F7FAFA',
  },
};

function Frame({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      role="presentation"
      focusable="false"
      aria-hidden="true"
      className="h-full w-full"
    >
      {children}
    </svg>
  );
}

function Shadow({ tone }: { tone: IconTone }) {
  return <ellipse cx="32" cy="57" rx="23" ry="2.6" fill={tone.ink} opacity="0.1" />;
}

/** Stacked parcels: the order is registered, not yet released. */
function PendingIcon({ tone }: { tone: IconTone }) {
  return (
    <Frame>
      <Shadow tone={tone} />
      {/* lower carton */}
      <rect
        x="7"
        y="35"
        width="50"
        height="20"
        rx="2.5"
        fill={tone.box}
        stroke={tone.ink}
        strokeWidth="1.7"
      />
      <path d="M7 41.5H57" stroke={tone.ink} strokeWidth="1.1" opacity="0.22" />
      <rect x="26.5" y="35" width="11" height="20" fill={tone.boxShade} opacity="0.85" />
      <path d="M12 45.5V52M15 45.5V50.5M18 45.5V52M21 45.5V49.5M24 45.5V51" stroke={tone.ink} strokeWidth="1.1" opacity="0.5" />
      {/* upper carton */}
      <rect
        x="17"
        y="15"
        width="30"
        height="20"
        rx="2.5"
        fill={tone.box}
        stroke={tone.ink}
        strokeWidth="1.7"
      />
      <path d="M17 21.5H47" stroke={tone.ink} strokeWidth="1.1" opacity="0.22" />
      <rect x="28.5" y="15" width="7" height="20" fill={tone.boxShade} opacity="0.85" />
      <rect
        x="36"
        y="24"
        width="8"
        height="6"
        rx="1"
        fill={tone.panel}
        stroke={tone.ink}
        strokeWidth="0.9"
      />
      <path d="M38 26.5H42" stroke={tone.ink} strokeWidth="0.9" opacity="0.6" />
    </Frame>
  );
}

/** Parcel waiting on the pickup counter with an approval flag. */
function ApprovedIcon({ tone }: { tone: IconTone }) {
  return (
    <Frame>
      <Shadow tone={tone} />
      {/* counter */}
      <path d="M5 51H59" stroke={tone.ink} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 51V56.5M52 51V56.5" stroke={tone.ink} strokeWidth="1.5" opacity="0.42" />
      {/* parcel on the counter */}
      <rect
        x="13"
        y="27"
        width="27"
        height="24"
        rx="2.5"
        fill={tone.box}
        stroke={tone.ink}
        strokeWidth="1.7"
      />
      <path d="M13 33.5H40" stroke={tone.ink} strokeWidth="1.1" opacity="0.22" />
      <rect x="24" y="27" width="6.5" height="24" fill={tone.boxShade} opacity="0.85" />
      <rect
        x="30.5"
        y="37"
        width="7"
        height="5.5"
        rx="0.9"
        fill={tone.panel}
        stroke={tone.ink}
        strokeWidth="0.9"
      />
      {/* approval flag */}
      <path d="M46 27V9" stroke={tone.ink} strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M46 9.5H59L55.5 15L59 20.5H46Z"
        fill={tone.accent}
        stroke={tone.ink}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M49 15L51.2 17.2L55 12.8"
        stroke="#F4F7F5"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Frame>
  );
}

/** Cargo truck with the parcel loaded in the bay. */
function PickedUpIcon({ tone }: { tone: IconTone }) {
  return (
    <Frame>
      <Shadow tone={tone} />
      {/* container */}
      <rect
        x="5"
        y="22"
        width="31"
        height="22"
        rx="2.5"
        fill={tone.panel}
        stroke={tone.ink}
        strokeWidth="1.7"
      />
      {/* parcel in the bay */}
      <rect x="9.5" y="27" width="15" height="13" rx="1.6" fill={tone.box} stroke={tone.ink} strokeWidth="1.3" />
      <rect x="15.5" y="27" width="3.6" height="13" fill={tone.boxShade} opacity="0.9" />
      <path d="M23 30.5H26.5" stroke={tone.ink} strokeWidth="1" opacity="0.45" />
      {/* cab */}
      <path
        d="M36 44V30H47L57 39V44Z"
        fill={tone.accent}
        stroke={tone.ink}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M38 33H46L52 39H38Z" fill={tone.panel} stroke={tone.ink} strokeWidth="1" strokeOpacity="0.4" />
      {/* chassis */}
      <path d="M5 44H57" stroke={tone.ink} strokeWidth="1.7" />
      <path d="M54 36H58" stroke="#F4F7F5" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
      {/* wheels */}
      <circle cx="16" cy="47" r="7" fill={tone.ink} />
      <circle cx="16" cy="47" r="2.6" fill={tone.panel} />
      <circle cx="46" cy="47" r="7" fill={tone.ink} />
      <circle cx="46" cy="47" r="2.6" fill={tone.panel} />
      {/* motion */}
      <path d="M2 28H7M1 33H5" stroke={tone.accent} strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
    </Frame>
  );
}

/** Last mile: delivery scooter carrying the carton. */
function OutForDeliveryIcon({ tone }: { tone: IconTone }) {
  return (
    <Frame>
      <Shadow tone={tone} />
      {/* wheels */}
      <circle cx="15" cy="48" r="7" fill={tone.ink} />
      <circle cx="15" cy="48" r="2.4" fill={tone.panel} />
      <circle cx="50" cy="48" r="7" fill={tone.ink} />
      <circle cx="50" cy="48" r="2.4" fill={tone.panel} />
      {/* frame */}
      <path
        d="M15 48H23L31 33H40"
        stroke={tone.accent}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M23 48H38" stroke={tone.ink} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M40 33L50 26" stroke={tone.ink} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M47 23H58" stroke={tone.ink} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="50" cy="29" r="2.2" fill={tone.accent} />
      {/* rack + parcel */}
      <path d="M4 27H22" stroke={tone.ink} strokeWidth="2" strokeLinecap="round" />
      <rect x="2" y="12" width="20" height="15" rx="1.8" fill={tone.box} stroke={tone.ink} strokeWidth="1.6" />
      <rect x="9.5" y="12" width="4" height="15" fill={tone.boxShade} opacity="0.9" />
      <path d="M4 16.5H20" stroke={tone.ink} strokeWidth="0.9" opacity="0.28" />
      {/* motion */}
      <path d="M1 38H8M0 43H6" stroke={tone.accent} strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
    </Frame>
  );
}

/** Handover: two open hands receiving the carton. */
function DeliveredIcon({ tone }: { tone: IconTone }) {
  return (
    <Frame>
      <Shadow tone={tone} />
      {/* hands */}
      <path
        d="M9 55C9 47 14 42 22 42H35V55Z"
        fill={tone.panel}
        stroke={tone.ink}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M30 55V42H43C51 42 56 47 56 55Z"
        fill={tone.panel}
        stroke={tone.ink}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M17 42V38M26 42V37M40 42V37M49 42V38" stroke={tone.ink} strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
      {/* carton */}
      <rect
        x="18"
        y="13"
        width="29"
        height="24"
        rx="2.4"
        fill={tone.box}
        stroke={tone.ink}
        strokeWidth="1.7"
      />
      <path d="M18 19.5H47" stroke={tone.ink} strokeWidth="1.1" opacity="0.22" />
      <rect x="29" y="13" width="6.5" height="24" fill={tone.boxShade} opacity="0.85" />
      {/* handover check */}
      <circle cx="52" cy="14" r="9" fill={tone.accent} stroke={tone.ink} strokeWidth="1.3" />
      <path
        d="M48 14L50.5 16.8L56 10.6"
        stroke="#F4F7F5"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Frame>
  );
}

const STAGE_ICON: Record<MainStage, (props: { tone: IconTone }) => ReactElement> = {
  PENDING: PendingIcon,
  APPROVED: ApprovedIcon,
  ASSIGNED: ApprovedIcon,
  PICKED_UP: PickedUpIcon,
  OUT_FOR_DELIVERY: OutForDeliveryIcon,
  DELIVERED: DeliveredIcon,
};

export function StageIcon({
  stage,
  tone,
  className,
}: {
  stage: MainStage;
  tone: IconTone;
  className?: string;
}) {
  const Icon = STAGE_ICON[stage] ?? PendingIcon;
  return (
    <span
      aria-hidden="true"
      className={className ? `block h-full w-full ${className}` : 'block h-full w-full'}
    >
      <Icon tone={tone} />
    </span>
  );
}

export function isMainStage(status: ParcelStatus): status is MainStage {
  return (
    status === 'PENDING' ||
    status === 'APPROVED' ||
    status === 'ASSIGNED' ||
    status === 'PICKED_UP' ||
    status === 'OUT_FOR_DELIVERY' ||
    status === 'DELIVERED'
  );
}
