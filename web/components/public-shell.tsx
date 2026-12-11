import Link from 'next/link';
import type { ReactNode } from 'react';

import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-ink/10 bg-fog/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand href={undefined} />
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.18em] text-ink-muted sm:block">
              Public waybill tracking
            </span>
            <Button asChild variant="outline" size="sm">
              <Link href="/login">Operator sign in</Link>
            </Button>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
      <footer className="border-t border-ink/10 px-4 py-5 sm:px-6">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-muted">
            Carry Me courier network
          </p>
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
            Public waybill tracking
          </p>
        </div>
      </footer>
    </div>
  );
}
