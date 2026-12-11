'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm font-sans text-sm font-semibold tracking-[0.01em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:pointer-events-none disabled:opacity-45 active:translate-y-px [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-route text-white shadow-[0_1px_0_0_#0B3BB5] hover:bg-route-dark',
        secondary:
          'bg-ink text-fog shadow-[0_1px_0_0_#000000] hover:bg-ink-soft',
        outline:
          'border border-ink/20 bg-white text-ink hover:border-ink/40 hover:bg-fog',
        ghost: 'text-ink hover:bg-ink/[0.06]',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[0_1px_0_0_#7d2c11] hover:bg-[#9e3715]',
        signal:
          'bg-signal-dark text-white shadow-[0_1px_0_0_#7d2c11] hover:bg-[#9e3715]',
        success:
          'bg-delivery text-white shadow-[0_1px_0_0_#0E6443] hover:bg-delivery-dark',
        link: 'text-route underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 px-3 text-xs',
        xs: 'h-7 px-2 text-[11px]',
        lg: 'h-11 px-6 text-[15px]',
        icon: 'h-9 w-9',
        'icon-sm': 'h-7 w-7',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
