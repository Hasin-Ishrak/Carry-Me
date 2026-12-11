import { Skeleton } from '@/components/ui/skeleton';

export function ManifestSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="border border-ink/10 bg-white shadow-desk" aria-hidden="true">
      <div className="flex h-10 items-center gap-6 border-b border-ink/10 bg-fog/80 px-4">
        {[8, 20, 28, 14, 16, 14].map((width, index) => (
          <Skeleton key={index} className="h-2" style={{ width: `${width}%` }} />
        ))}
      </div>
      <div className="divide-y divide-ink/[0.07]">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={rowIndex} className="flex items-center gap-6 px-4 py-4">
            <Skeleton className="h-3 w-5" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-14" />
            <Skeleton className="ml-auto h-6 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
