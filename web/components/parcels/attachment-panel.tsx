'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CircleAlert,
  ExternalLink,
  Loader2,
  Paperclip,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';

import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type {
  AttachmentKind,
  AttachmentStatus,
  Parcel,
  ParcelAttachment,
} from '@/lib/types';

const ACCEPTED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const ACCEPT_ATTR = ACCEPTED_MIME.join(',');
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PDF_MAX_BYTES = 10 * 1024 * 1024;
const POLL_INTERVAL_MS = 3000;

const KIND_LABEL: Record<AttachmentKind, string> = {
  INVOICE: 'Invoice',
  NOTE: 'Note',
};

const ATTACHMENT_STATUS_META: Record<
  AttachmentStatus,
  { label: string; className: string }
> = {
  QUEUED: {
    label: 'Queued',
    className: 'border-route/25 bg-route-soft text-route-dark',
  },
  READY: {
    label: 'Ready',
    className: 'border-delivery/30 bg-delivery-soft text-delivery-dark',
  },
  FAILED: {
    label: 'Failed',
    className: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${Math.max(Math.round(kilobytes), 1)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

function statusMetaFor(status: AttachmentStatus) {
  return ATTACHMENT_STATUS_META[status] ?? ATTACHMENT_STATUS_META.QUEUED;
}

/**
 * Invoice / note attachments for one parcel. Upload is offered only when the
 * parent says the viewer may edit; the API still enforces ownership.
 */
export function AttachmentPanel({
  parcel,
  canEdit,
}: {
  parcel: Parcel;
  canEdit: boolean;
}) {
  const parcelId = parcel.id;
  const [attachments, setAttachments] = useState<ParcelAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [kind, setKind] = useState<AttachmentKind>('INVOICE');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!parcelId) return;
    let cancelled = false;

    setLoading(true);
    setLoadError(null);
    api
      .listAttachments(parcelId)
      .then((rows) => {
        if (!cancelled) setAttachments(rows);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setLoadError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [parcelId]);

  const hasQueued = attachments.some((attachment) => attachment.status === 'QUEUED');

  useEffect(() => {
    if (!parcelId || !hasQueued) return;

    const timer = window.setInterval(() => {
      api
        .listAttachments(parcelId)
        .then((rows) => setAttachments(rows))
        .catch(() => {
          // Keep the last good list; the next tick retries.
        });
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [parcelId, hasQueued]);

  function validateFile(candidate: File, targetKind: AttachmentKind): string | null {
    if (!ACCEPTED_MIME.includes(candidate.type)) {
      return 'Use a JPEG, PNG, WebP image or a PDF.';
    }
    if (candidate.type === 'application/pdf') {
      if (candidate.size > PDF_MAX_BYTES) return 'PDF must be 10 MB or smaller.';
    } else if (candidate.size > IMAGE_MAX_BYTES) {
      return 'Image must be 5 MB or smaller.';
    }
    const existing = attachments.find(
      (attachment) =>
        attachment.kind === targetKind && attachment.status !== 'FAILED',
    );
    if (existing) {
      return `${KIND_LABEL[targetKind]} is already attached. Remove it first.`;
    }
    return null;
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setFile(next);
    setFileError(next ? validateFile(next, kind) : null);
  }

  function handleKindChange(value: string) {
    const nextKind = value as AttachmentKind;
    setKind(nextKind);
    setFileError(file ? validateFile(file, nextKind) : null);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parcelId || !file || uploading) return;

    const problem = validateFile(file, kind);
    if (problem) {
      setFileError(problem);
      return;
    }

    setUploading(true);
    setFileError(null);
    try {
      const created = await api.uploadAttachment(parcelId, kind, file);
      setAttachments((current) => [
        created,
        ...current.filter((attachment) => attachment.id !== created.id),
      ]);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      // Move to the other kind when it is still free, so a second file is one click away.
      setKind((current) => {
        const other: AttachmentKind = created.kind === 'INVOICE' ? 'NOTE' : 'INVOICE';
        const otherTaken = attachments.some(
          (attachment) => attachment.kind === other && attachment.status !== 'FAILED',
        );
        return otherTaken ? current : other;
      });
      toast.success(`${KIND_LABEL[created.kind]} uploaded`, {
        description: `${created.fileName} is queued for processing.`,
      });
    } catch (cause) {
      const message = errorMessage(cause);
      setFileError(message);
      toast.error('Upload failed', { description: message });
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove(attachment: ParcelAttachment) {
    if (!parcelId || removingId) return;
    setRemovingId(attachment.id);
    try {
      await api.deleteAttachment(parcelId, attachment.id);
      setAttachments((current) =>
        current.filter((row) => row.id !== attachment.id),
      );
      toast.success('Attachment removed', { description: attachment.fileName });
    } catch (cause) {
      toast.error('Could not remove attachment', {
        description: errorMessage(cause),
      });
    } finally {
      setRemovingId(null);
    }
  }

  async function reload() {
    if (!parcelId) return;
    setLoading(true);
    setLoadError(null);
    try {
      setAttachments(await api.listAttachments(parcelId));
    } catch (cause) {
      setLoadError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  if (!parcelId) return null;

  const kindTaken = attachments.some(
    (attachment) => attachment.kind === kind && attachment.status !== 'FAILED',
  );

  return (
    <section aria-labelledby="detail-attachments-heading">
      <div className="flex items-center justify-between gap-3">
        <h3 id="detail-attachments-heading" className="eyebrow">
          Attachments
        </h3>
        <div className="flex items-center gap-2">
          {attachments.length > 0 && (
            <Badge variant="secondary">
              {attachments.length} {attachments.length === 1 ? 'file' : 'files'}
            </Badge>
          )}
          <Button
            variant="outline"
            size="xs"
            onClick={() => void reload()}
            disabled={loading}
            aria-label="Refresh attachments"
          >
            <RefreshCw className={loading ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {loading && attachments.length === 0 ? (
          <p className="text-[12px] text-ink-muted">Loading attachments…</p>
        ) : loadError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border border-destructive/30 bg-destructive/5 px-3 py-2">
            <p className="text-[12px] text-destructive">{loadError}</p>
            <Button variant="outline" size="xs" onClick={() => void reload()}>
              Retry
            </Button>
          </div>
        ) : attachments.length === 0 ? (
          <EmptyState
            compact
            icon={<Paperclip />}
            title="No invoice or note attached yet."
            description="Invoices and notes help dispatch resolve issues at the door."
          />
        ) : (
          <ul className="divide-y divide-ink/10 border border-ink/10 bg-white">
            {attachments.map((attachment) => {
              const meta = statusMetaFor(attachment.status);
              return (
                <li
                  key={attachment.id}
                  className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {KIND_LABEL[attachment.kind] ?? attachment.kind}
                      </Badge>
                      <span
                        className="max-w-[13rem] truncate text-[13px] font-medium text-ink sm:max-w-[18rem]"
                        title={attachment.fileName}
                      >
                        {attachment.fileName}
                      </span>
                      <span className="font-mono text-[10px] text-ink-muted">
                        {formatBytes(attachment.bytes)}
                      </span>
                      <Badge variant="outline" className={cn(meta.className)}>
                        {attachment.status === 'QUEUED' && (
                          <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                        )}
                        {meta.label}
                      </Badge>
                    </div>

                    {attachment.status === 'FAILED' && (
                      <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-destructive">
                        <CircleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          {attachment.failureReason ||
                            'Processing failed. Remove it and try again.'}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 self-start">
                    {attachment.status === 'READY' && (
                      <Button asChild variant="ghost" size="xs">
                        <a
                          href={attachment.secureUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${KIND_LABEL[attachment.kind] ?? 'attachment'} ${attachment.fileName} in a new tab`}
                        >
                          <ExternalLink />
                          Open
                        </a>
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void handleRemove(attachment)}
                        disabled={removingId !== null}
                        aria-label={`Remove ${attachment.fileName}`}
                        title={`Remove ${attachment.fileName}`}
                        className="text-ink-muted hover:text-destructive"
                      >
                        {removingId === attachment.id ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Trash2 />
                        )}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {canEdit && (
          <form
            onSubmit={handleUpload}
            className="border border-ink/10 bg-fog/60 p-3"
            aria-labelledby="attachment-upload-heading"
          >
            <div className="flex items-center gap-1.5">
              <Upload className="h-3 w-3 text-route" aria-hidden="true" />
              <p id="attachment-upload-heading" className="field-label">
                Add attachment
              </p>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <div>
                <Label htmlFor="attachment-kind" className="sr-only">
                  Attachment kind
                </Label>
                <Select
                  value={kind}
                  onValueChange={handleKindChange}
                  disabled={uploading}
                >
                  <SelectTrigger id="attachment-kind" aria-label="Attachment kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INVOICE">Invoice</SelectItem>
                    <SelectItem value="NOTE">Note</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="attachment-file" className="sr-only">
                  Attachment file
                </Label>
                <input
                  ref={fileInputRef}
                  id="attachment-file"
                  type="file"
                  accept={ACCEPT_ATTR}
                  onChange={handleFileChange}
                  disabled={uploading}
                  aria-invalid={Boolean(fileError) || undefined}
                  aria-describedby={
                    fileError ? 'attachment-file-hint attachment-file-error' : 'attachment-file-hint'
                  }
                  className="block h-10 w-full cursor-pointer rounded-sm border border-ink/20 bg-white font-mono text-[11px] text-ink-muted file:mr-3 file:h-full file:cursor-pointer file:border-0 file:bg-ink file:px-3 file:font-mono file:text-[10px] file:uppercase file:tracking-[0.12em] file:text-fog hover:file:bg-ink-soft focus-visible:border-route focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route/25 disabled:cursor-not-allowed disabled:bg-fog disabled:opacity-60 aria-[invalid=true]:border-signal-dark"
                />
              </div>
            </div>

            <p
              id="attachment-file-hint"
              className="mt-1.5 text-[11px] leading-relaxed text-ink-muted"
            >
              Attach two images, or one image and one PDF. Images up to 5 MB, PDFs up to 10 MB.
            </p>

            {fileError && (
              <p
                id="attachment-file-error"
                className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-destructive"
              >
                <CircleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                {fileError}
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                {kindTaken
                  ? `${KIND_LABEL[kind]} already attached`
                  : file
                    ? `${formatBytes(file.size)} selected`
                    : 'No file selected'}
              </p>
              <Button
                type="submit"
                size="sm"
                disabled={!file || uploading || Boolean(fileError) || kindTaken}
              >
                {uploading ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Uploading
                  </>
                ) : (
                  <>
                    <Upload />
                    Upload
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
