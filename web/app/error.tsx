'use client';

import { CircleAlert, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-fog px-5 py-12">
      <section className="w-full max-w-lg border border-ink/10 bg-white p-6 shadow-desk sm:p-8">
        <p className="eyebrow">Carry Me / Recovery</p>
        <h1 className="mt-3 flex items-center gap-2 font-display text-2xl font-semibold text-ink">
          <CircleAlert className="h-5 w-5 text-destructive" />
          This screen could not load
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          A temporary problem stopped the page from finishing. Your saved records are safe.
          Try again, or return to the sign-in page if this keeps happening.
        </p>
        <p className="mt-3 break-words border border-ink/10 bg-fog px-3 py-2 font-mono text-[11px] text-ink-muted">
          {error.message || 'Unexpected application error'}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={reset}>
            <RefreshCw />
            Try again
          </Button>
          <Button variant="outline" onClick={() => window.location.assign('/login')}>
            Back to sign in
          </Button>
        </div>
      </section>
    </main>
  );
}
