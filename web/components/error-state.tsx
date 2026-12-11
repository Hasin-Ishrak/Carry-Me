import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/empty-state';

export function ErrorState({
  message,
  title = 'Could not load this section',
  onRetry,
  compact = false,
}: {
  message: string;
  title?: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{message}</span>
          {onRetry && (
            <Button variant="outline" size="xs" onClick={onRetry} className="bg-white/50">
              <RefreshCw />
              Retry
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="border border-destructive/25 bg-[#FDF0EB] px-6 py-8">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center border border-destructive/20 bg-white text-destructive">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="font-display text-lg font-semibold text-ink">{title}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-destructive">{message}</p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
            <RefreshCw />
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}

export function NotFoundState({ message }: { message: string }) {
  return (
    <EmptyState
      icon={<Inbox />}
      title="No matching waybill"
      description={message}
    />
  );
}
