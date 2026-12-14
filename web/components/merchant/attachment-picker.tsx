'use client';

import { useId, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import { Paperclip, X } from 'lucide-react';

import { Button } from '@/components/ui/button';

export interface RowAttachments {
  invoice: File | null;
  note: File | null;
}

export const EMPTY_ATTACHMENTS: RowAttachments = { invoice: null, note: null };

export const ATTACHMENT_GUIDANCE = 'Attach two images, or one image and one PDF.';

const SLOTS = [
  { kind: 'invoice', label: 'Invoice' },
  { kind: 'note', label: 'Note' },
] as const;

type SlotKind = (typeof SLOTS)[number]['kind'];

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PDF_TYPE = 'application/pdf';
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PDF_MAX_BYTES = 10 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function inspectFile(file: File, other: File | null): string | null {
  const isPdf = file.type === PDF_TYPE;
  if (!isPdf && !IMAGE_TYPES.has(file.type)) {
    return 'That file type is not accepted. Use JPEG, PNG, WebP or PDF.';
  }
  if (isPdf && other?.type === PDF_TYPE) {
    return 'Only one PDF is allowed across invoice and note.';
  }
  if (isPdf && file.size > PDF_MAX_BYTES) {
    return 'That PDF is larger than 10 MB.';
  }
  if (!isPdf && file.size > IMAGE_MAX_BYTES) {
    return 'That image is larger than 5 MB.';
  }
  return null;
}

/**
 * One invoice slot and one note slot per parcel row. The panel refuses files
 * that break the two-file / one-PDF / size rules and explains the rule.
 */
export function AttachmentPicker({
  value,
  onChange,
  disabled,
}: {
  value: RowAttachments;
  onChange: (value: RowAttachments) => void;
  disabled?: boolean;
}) {
  const baseId = useId().replace(/:/g, '');
  const invoiceInput = useRef<HTMLInputElement>(null);
  const noteInput = useRef<HTMLInputElement>(null);
  const inputRefs: Record<SlotKind, RefObject<HTMLInputElement | null>> = {
    invoice: invoiceInput,
    note: noteInput,
  };
  const [problem, setProblem] = useState<string | null>(null);

  function handleFile(kind: SlotKind, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    // Reset so re-picking the same file fires change again.
    event.target.value = '';
    if (!file) return;

    const other = value[kind === 'invoice' ? 'note' : 'invoice'];
    const message = inspectFile(file, other);
    if (message) {
      setProblem(message);
      return;
    }

    setProblem(null);
    onChange({ ...value, [kind]: file });
  }

  function removeFile(kind: SlotKind) {
    setProblem(null);
    onChange({ ...value, [kind]: null });
  }

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-2">
        {SLOTS.map(({ kind, label }) => {
          const file = value[kind];
          const inputId = `${baseId}-${kind}`;
          return (
            <div key={kind} className="border border-ink/10 bg-white px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
                  {label}
                </span>
                {file ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => removeFile(kind)}
                    disabled={disabled}
                    aria-label={`Remove ${label.toLowerCase()} file`}
                    className="h-5 px-1 text-ink-muted hover:text-destructive"
                  >
                    <X />
                    Remove
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => inputRefs[kind].current?.click()}
                    disabled={disabled}
                    aria-label={`Choose ${label.toLowerCase()} file`}
                  >
                    <Paperclip />
                    Choose
                  </Button>
                )}
              </div>
              <input
                id={inputId}
                ref={inputRefs[kind]}
                type="file"
                accept={ACCEPT}
                onChange={(event) => handleFile(kind, event)}
                disabled={disabled}
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              {file ? (
                <p className="mt-1.5 flex items-baseline gap-1.5 text-[11px] leading-snug text-ink">
                  <span className="truncate font-medium" title={file.name}>
                    {file.name}
                  </span>
                  <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-muted">
                    {formatSize(file.size)}
                  </span>
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">No file</p>
              )}
            </div>
          );
        })}
      </div>
      {problem ? (
        <div
          role="alert"
          className="mt-2 border border-signal/40 bg-signal-soft px-2.5 py-2"
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-signal-dark">
            {ATTACHMENT_GUIDANCE}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{problem}</p>
        </div>
      ) : (
        <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
          Images up to 5 MB, PDF up to 10 MB.
        </p>
      )}
    </div>
  );
}
