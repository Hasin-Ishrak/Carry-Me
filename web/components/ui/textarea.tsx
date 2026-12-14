import * as React from 'react';

import { cn } from '@/lib/utils';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[80px] w-full rounded-sm border border-ink/20 bg-white px-3 py-2 font-sans text-sm text-ink shadow-[inset_0_1px_0_rgba(12,27,42,0.03)] transition-colors placeholder:text-ink-muted focus:border-route focus:outline-none focus:ring-2 focus:ring-route/25 disabled:cursor-not-allowed disabled:bg-fog disabled:opacity-60',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export { Textarea };
