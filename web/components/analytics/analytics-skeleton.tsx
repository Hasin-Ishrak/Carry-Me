'use client';

import { Skeleton } from '@/components/ui/skeleton';

export function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading delivery analytics">
      <div className="grid grid-cols-2 gap-px overflow-hidden border border-ink/15 bg-ink/10 sm:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} aria-hidden="true" className="min-w-0 bg-white/70 px-4 py-3">
            <Skeleton className="h-2 w-16" />
            <Skeleton className="mt-3 h-4 w-20" />
            <Skeleton className="mt-2 h-2 w-12" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="desk-panel p-5 sm:p-6 lg:col-span-2">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="mt-3 h-4 w-56" />
          <Skeleton className="mt-6 h-[248px] w-full" />
        </div>
        <div className="desk-panel p-5 sm:p-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3 w-52" />
          <Skeleton className="mt-6 h-[200px] w-full" />
        </div>
        <div className="desk-panel p-5 sm:p-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3 w-52" />
          <Skeleton className="mt-6 h-[200px] w-full" />
        </div>
      </div>
    </div>
  );
}
