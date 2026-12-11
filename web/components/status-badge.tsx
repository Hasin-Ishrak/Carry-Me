import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { statusMeta } from '@/lib/status';
import type { ParcelStatus } from '@/lib/types';

export function StatusBadge({
  status,
  className,
  dot = true,
}: {
  status: ParcelStatus | string;
  className?: string;
  dot?: boolean;
}) {
  const meta = statusMeta(status);
  return (
    <Badge variant="outline" className={cn(meta.badge, className)}>
      {dot && <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />}
      {meta.label}
    </Badge>
  );
}
