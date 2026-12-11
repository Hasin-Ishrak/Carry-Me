import Link from 'next/link';

import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-fog px-6">
      <Brand href={undefined} />
      <div className="max-w-md text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-signal-dark">
          Route closed / 404
        </p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink">
          This line does not exist.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          The page you followed is not part of the dispatch network. Check the
          address or return to the waybill desk.
        </p>
        <Button asChild className="mt-6">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
      <div aria-hidden="true" className="flex items-center gap-1.5">
        <span className="h-1 w-1 rounded-full bg-route" />
        <span className="h-px w-12 border-t border-dashed border-ink/25" />
        <span className="h-1 w-1 rounded-full bg-signal" />
      </div>
    </div>
  );
}
