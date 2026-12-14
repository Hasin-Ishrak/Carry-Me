'use client';

import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: 'border-ink/15 bg-white font-sans text-ink shadow-desk',
          title: 'font-semibold',
          description: 'text-ink-muted',
        },
      }}
    />
  );
}
