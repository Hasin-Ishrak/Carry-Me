import * as React from 'react';

import { cn } from '@/lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-10 w-full rounded-sm border border-ink/20 bg-white px-3 py-2 font-sans text-sm text-ink shadow-[inset_0_1px_0_rgba(12,27,42,0.03)] transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-ink-muted focus-visible:border-route focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route/25 disabled:cursor-not-allowed disabled:bg-fog disabled:opacity-60 aria-[invalid=true]:border-signal-dark aria-[invalid=true]:focus-visible:ring-signal/25',
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export { Input };
