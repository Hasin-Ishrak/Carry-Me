import Link from 'next/link';

import { cn } from '@/lib/utils';

interface BrandProps {
  variant?: 'ink' | 'light';
  href?: string;
  compact?: boolean;
  className?: string;
}

function BrandMark({ variant }: { variant: 'ink' | 'light' }) {
  const light = variant === 'light';
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden',
        light ? 'border border-fog/25 bg-white/[0.06]' : 'border border-ink/15 bg-ink',
      )}
    >
      <svg viewBox="0 0 36 36" className="h-full w-full">
        <path
          d="M5 27C10 27 10 11 18 11s8 14 13 9"
          fill="none"
          stroke={light ? '#F4F7F5' : '#F4F7F5'}
          strokeWidth="1.8"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
        <circle cx="5" cy="27" r="2.2" fill="#1457FF" />
        <circle cx="18" cy="11" r="2.2" fill="#F4F7F5" />
        <circle cx="31" cy="20" r="2.6" fill="#F0642D" />
      </svg>
    </span>
  );
}

export function Brand({ variant = 'ink', href = '/', compact = false, className }: BrandProps) {
  const content = (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BrandMark variant={variant} />
      <span className="flex flex-col justify-center">
        <span
          className={cn(
            'font-display text-[18px] font-bold uppercase leading-none tracking-[0.07em]',
            variant === 'light' ? 'text-fog' : 'text-ink',
          )}
        >
          Carry Me
        </span>
        {!compact && (
          <span
            className={cn(
              'mt-1 font-mono text-[8px] uppercase tracking-[0.28em]',
              variant === 'light' ? 'text-fog/50' : 'text-ink-muted',
            )}
          >
            Courier network
          </span>
        )}
      </span>
    </span>
  );

  if (!href) return content;
  return (
    <Link
      href={href}
      className="inline-flex rounded-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2"
    >
      {content}
    </Link>
  );
}
