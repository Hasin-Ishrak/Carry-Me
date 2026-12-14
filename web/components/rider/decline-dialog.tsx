'use client';

import { useEffect, useId, useState } from 'react';
import { Loader2 } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ASSIGNMENT_DECLINE_REASONS, parcelTrackingNo } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { AssignmentDeclineReason, Parcel } from '@/lib/types';

export interface DeclineResult {
  reason: AssignmentDeclineReason;
  note?: string;
}

export function DeclineDialog({
  parcel,
  open,
  busy = false,
  onOpenChange,
  onConfirm,
}: {
  parcel: Parcel | null;
  open: boolean;
  busy?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (result: DeclineResult) => void;
}) {
  const groupName = useId();
  const noteId = useId();
  const [reason, setReason] = useState<AssignmentDeclineReason | ''>('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason('');
    setNote('');
  }, [open]);

  if (!parcel) return null;

  const trackingNo = parcelTrackingNo(parcel);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto"
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <AlertDialogHeader>
          <p className="eyebrow text-signal-dark">Decline assignment</p>
          <AlertDialogTitle>Send this stop back to dispatch?</AlertDialogTitle>
          <AlertDialogDescription>
            Waybill{' '}
            <span translate="no" className="font-mono text-[12px] text-ink">
              {trackingNo}
            </span>{' '}
            leaves your offers and returns to the dispatch desk. Tell dispatch why you cannot
            take it.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="mt-5 space-y-4">
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="field-label mb-2">Reason (required)</legend>
            <div className="grid gap-2">
              {ASSIGNMENT_DECLINE_REASONS.map((option) => {
                const active = reason === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 border px-3 py-2.5 text-[13px] text-ink transition-colors',
                      active
                        ? 'border-signal/60 bg-signal-soft/60'
                        : 'border-ink/15 bg-white hover:border-ink/30',
                      busy && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <input
                      type="radio"
                      name={groupName}
                      value={option.value}
                      checked={active}
                      onChange={() => setReason(option.value)}
                      disabled={busy}
                      className="h-3.5 w-3.5 shrink-0 accent-signal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2"
                    />
                    <span>{option.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={noteId} className="field-label">
                Note (optional)
              </Label>
              <span className="font-mono text-[9px] tabular-nums text-ink-muted">
                {note.length}/240
              </span>
            </div>
            <Textarea
              id={noteId}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={240}
              disabled={busy}
              placeholder="Van is full / address is outside my zone"
              className="min-h-[72px]"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-ink/10 pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={!reason || busy}
            onClick={() => {
              if (!reason) return;
              onConfirm({ reason, note: note.trim() || undefined });
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : null}
            {busy ? 'Declining…' : 'Confirm decline'}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
