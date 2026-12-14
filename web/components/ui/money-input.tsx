'use client';

import * as React from 'react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface MoneyInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'inputMode'
  > {
  value: string;
  onValueChange: (value: string) => void;
}

/**
 * Text-backed money field. Browser number inputs change on wheel/arrow keys,
 * which makes touchpad scrolling silently rewrite amounts.
 */
export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(
  ({ value, onValueChange, className, onWheel, onKeyDown, ...props }, ref) => {
    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const digits = event.target.value.replace(/[^\d]/g, '').slice(0, 9);
      onValueChange(digits);
    };

    return (
      <Input
        ref={ref}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={value}
        onChange={handleChange}
        onWheel={(event) => {
          onWheel?.(event);
          if (!event.defaultPrevented) event.currentTarget.blur();
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
          }
        }}
        className={cn('font-mono tabular-nums', className)}
        {...props}
      />
    );
  },
);
MoneyInput.displayName = 'MoneyInput';
