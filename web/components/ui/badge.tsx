import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-medium uppercase leading-4 tracking-[0.08em] transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-route text-white',
        secondary: 'border-ink/15 bg-fog-deep text-ink',
        outline: 'border-ink/20 bg-transparent text-ink-muted',
        destructive: 'border-transparent bg-destructive text-destructive-foreground',
        success: 'border-delivery/30 bg-delivery-soft text-delivery-dark',
        warning: 'border-signal/35 bg-signal-soft text-signal-dark',
        ink: 'border-ink bg-ink text-fog',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
