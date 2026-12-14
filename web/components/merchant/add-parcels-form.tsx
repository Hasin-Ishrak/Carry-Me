'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { CircleAlert, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api, errorMessage } from '@/lib/api';
import { isKnownArea } from '@/lib/areas';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BulkParcelInput, BulkParcelResponse, PaymentType, Zone } from '@/lib/types';

import { AreaInput } from './area-input';
import { AttachmentPicker, EMPTY_ATTACHMENTS, type RowAttachments } from './attachment-picker';

type DraftField =
  | 'zoneId'
  | 'receiverName'
  | 'receiverPhone'
  | 'receiverAddress'
  | 'area'
  | 'codAmount'
  | 'paymentType';

interface DraftRow {
  key: string;
  zoneId: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  area: string;
  codAmount: string;
  paymentType: PaymentType;
  attachments: RowAttachments;
}

type RowErrors = Partial<Record<DraftField, string>>;

const MAX_ROWS = 50;

function blankDraft(key: string): DraftRow {
  return {
    key,
    zoneId: '',
    receiverName: '',
    receiverPhone: '',
    receiverAddress: '',
    area: '',
    codAmount: '',
    paymentType: 'COD',
    attachments: { ...EMPTY_ATTACHMENTS },
  };
}

const FIELD_LABELS: Record<DraftField, string> = {
  zoneId: 'zone',
  receiverName: 'receiver name',
  receiverPhone: 'receiver phone',
  receiverAddress: 'delivery address',
  area: 'area',
  codAmount: 'COD amount',
  paymentType: 'payment',
};

function validateRow(row: DraftRow, zoneName: string | null | undefined): RowErrors {
  const errors: RowErrors = {};
  if (!row.zoneId) errors.zoneId = 'Choose a delivery zone.';
  if (!row.receiverName.trim()) errors.receiverName = 'Add the receiver name.';
  if (!row.receiverPhone.trim()) errors.receiverPhone = 'Add the receiver phone.';
  if (!row.receiverAddress.trim()) errors.receiverAddress = 'Add the delivery address.';
  // The area stays optional, but free text must match a suggestion for the zone.
  if (row.area.trim() && !isKnownArea(zoneName, row.area)) {
    errors.area = 'Pick a suggested area.';
  }
  // Prepaid parcels collect nothing, so the amount field is not rendered at all.
  if (row.paymentType === 'COD') {
    if (row.codAmount.trim() === '') {
      errors.codAmount = 'Add a COD amount (0 is allowed).';
    } else {
      const amount = Number(row.codAmount);
      if (!Number.isFinite(amount) || amount < 0) {
        errors.codAmount = 'COD must be zero or more.';
      } else if (!Number.isInteger(amount)) {
        errors.codAmount = 'COD must be a whole number.';
      }
    }
  }
  return errors;
}

function rowIsComplete(row: DraftRow, zoneName: string | null | undefined): boolean {
  return Object.keys(validateRow(row, zoneName)).length === 0;
}

export function AddParcelsForm({
  zones,
  zonesLoading,
  zonesError,
  onRetryZones,
  onQueued,
  onRequestRefresh,
}: {
  zones: Zone[];
  zonesLoading: boolean;
  zonesError: string | null;
  onRetryZones: () => void;
  onQueued?: (result: BulkParcelResponse) => void;
  onRequestRefresh?: () => void;
}) {
  const counter = useRef(1);
  const formRef = useRef<HTMLFormElement>(null);
  const [rows, setRows] = useState<DraftRow[]>([blankDraft('row-0')]);
  const [errors, setErrors] = useState<Record<string, RowErrors>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<BulkParcelResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const zoneMap = useMemo(() => new Map(zones.map((zone) => [zone.id, zone.name])), [zones]);

  function updateRow(key: string, field: DraftField, value: string) {
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        // Areas are zone-scoped, so a zone change resets any typed keyword.
        if (field === 'zoneId') return { ...row, zoneId: value, area: '' };
        return { ...row, [field]: value };
      }),
    );
    setErrors((current) => {
      if (!current[key]?.[field] && !(field === 'zoneId' && current[key]?.area)) {
        return current;
      }
      const next = { ...current };
      const rowErrors = { ...next[key] };
      delete rowErrors[field];
      if (field === 'zoneId') delete rowErrors.area;
      if (Object.keys(rowErrors).length === 0) delete next[key];
      else next[key] = rowErrors;
      return next;
    });
  }

  function setRowAttachments(key: string, attachments: RowAttachments) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, attachments } : row)),
    );
  }

  function setPaymentType(key: string, paymentType: PaymentType) {
    setRows((current) =>
      current.map((row) =>
        row.key === key
          ? {
              ...row,
              paymentType,
              // Prepaid rows carry a zero amount so the payload stays unambiguous.
              codAmount: paymentType === 'PREPAID' ? '0' : '',
            }
          : row,
      ),
    );
    setErrors((current) => {
      if (!current[key]?.codAmount) return current;
      const next = { ...current };
      const rowErrors = { ...next[key] };
      delete rowErrors.codAmount;
      if (Object.keys(rowErrors).length === 0) delete next[key];
      else next[key] = rowErrors;
      return next;
    });
  }

  function addRow() {
    if (rows.length >= MAX_ROWS) return;
    const key = `row-${counter.current++}`;
    setRows((current) => [...current, blankDraft(key)]);
  }

  function removeRow(key: string) {
    if (rows.length === 1) return;
    setRows((current) => current.filter((row) => row.key !== key));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: Record<string, RowErrors> = {};
    for (const row of rows) {
      const rowErrors = validateRow(row, zoneMap.get(row.zoneId));
      if (Object.keys(rowErrors).length > 0) nextErrors[row.key] = rowErrors;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError('Some consignments need attention. Check the highlighted fields.');
      setSuccess(null);
      focusFirstInvalidField(nextErrors);
      return;
    }

    setErrors({});
    setFormError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const parcels: BulkParcelInput[] = rows.map((row) => {
        const area = row.area.trim();
        return {
          zoneId: row.zoneId,
          receiverName: row.receiverName.trim(),
          receiverPhone: row.receiverPhone.trim(),
          receiverAddress: row.receiverAddress.trim(),
          ...(area ? { area } : {}),
          codAmount: row.paymentType === 'PREPAID' ? 0 : Number(row.codAmount),
          paymentType: row.paymentType,
        };
      });
      const filesByRow = new Map<
        number,
        { kind: 'INVOICE' | 'NOTE'; file: File }[]
      >();
      rows.forEach((row, index) => {
        const files: { kind: 'INVOICE' | 'NOTE'; file: File }[] = [];
        if (row.attachments.invoice) {
          files.push({ kind: 'INVOICE', file: row.attachments.invoice });
        }
        if (row.attachments.note) {
          files.push({ kind: 'NOTE', file: row.attachments.note });
        }
        if (files.length > 0) filesByRow.set(index, files);
      });
      const result = await api.createBulkParcels(parcels, filesByRow);
      setSuccess(result);
      setRows([blankDraft(`row-${counter.current++}`)]);
      toast.success('Batch accepted', {
        description: `${result.queued} ${result.queued === 1 ? 'parcel' : 'parcels'} queued, live at ${formatClock(result.releaseAt)}.`,
      });
      onQueued?.(result);
    } catch (cause) {
      const message = errorMessage(cause);
      setFormError(message);
      toast.error('Batch not queued', { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  function focusFirstInvalidField(nextErrors: Record<string, RowErrors>) {
    const firstKey = Object.keys(nextErrors)[0];
    if (!firstKey) return;
    const rowErrors = nextErrors[firstKey];
    const fieldIds: Array<[DraftField, string]> = [
      ['zoneId', `zone-${firstKey}`],
      ['receiverName', `name-${firstKey}`],
      ['receiverPhone', `phone-${firstKey}`],
      ['receiverAddress', `address-${firstKey}`],
      ['area', `area-${firstKey}`],
      ['codAmount', `cod-${firstKey}`],
    ];
    const match = fieldIds.find(([field]) => Boolean(rowErrors[field]));
    if (!match) return;
    formRef.current?.querySelector<HTMLElement>(`#${match[1]}`)?.focus();
  }

  const incompleteRows = rows.filter(
    (row) => !rowIsComplete(row, zoneMap.get(row.zoneId)),
  ).length;
  const zonesReady = !zonesLoading && !zonesError;
  const formReady = incompleteRows === 0 && zonesReady;
  const disabledHint = zonesLoading
    ? 'Loading zones\u2026'
    : zonesError
      ? 'Zones unavailable. Retry zones to queue this batch.'
      : incompleteRows > 0
        ? `${incompleteRows} of ${rows.length} ${
            incompleteRows === 1 ? 'row is' : 'rows are'
          } incomplete. Complete every row to queue this batch.`
        : null;

  const totalRowsWithErrors = Object.keys(errors).length;

  return (
    <section id="intake" aria-labelledby="intake-heading" className="scroll-mt-24">
      <div className="border border-ink/10 bg-white shadow-desk">
        <div className="flex flex-col gap-3 border-b border-ink/10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-ink/15 bg-ink font-mono text-[10px] text-fog">
              01
            </span>
            <div>
              <p className="eyebrow text-[9px]">Intake</p>
              <h2
                id="intake-heading"
                className="mt-1 font-display text-xl font-semibold leading-tight tracking-tight text-ink"
              >
                New consignment
              </h2>
              <p className="mt-1 text-[13px] text-ink-muted">
                Add up to 50 parcels in one batch. The batch releases into the
                live manifest on a short delay.
              </p>
            </div>
          </div>
          <Badge variant="secondary" className="self-start sm:self-auto">
            {rows.length} / {MAX_ROWS} rows
          </Badge>
        </div>

        {(success || formError) && (
          <div className="space-y-2 border-b border-ink/10 px-4 py-3 sm:px-5">
            {success && (
              <Alert variant="success" aria-live="polite">
                <AlertTitle>Batch accepted</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <span className="font-mono font-semibold">
                      {success.queued} {success.queued === 1 ? 'parcel' : 'parcels'}
                    </span>{' '}
                    queued, live at{' '}
                    <span className="font-mono font-semibold text-delivery-dark">
                      {formatClock(success.releaseAt)}
                    </span>
                    .
                  </span>
                  {onRequestRefresh && (
                    <Button variant="outline" size="xs" onClick={onRequestRefresh}>
                      <RefreshCw />
                      Refresh manifest
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {formError && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertTitle>Could not queue this batch</AlertTitle>
                <AlertDescription>
                  {formError}
                  {totalRowsWithErrors > 0 && (
                    <span className="mt-1 block text-[12px]">
                      {totalRowsWithErrors}{' '}
                      {totalRowsWithErrors === 1 ? 'consignment has' : 'consignments have'} incomplete
                      or invalid fields.
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {zonesError && (
          <div className="border-b border-ink/10 px-4 py-3 sm:px-5">
            <Alert variant="warning">
              <CircleAlert />
              <AlertTitle>Zones unavailable</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{zonesError} You can prepare rows, but cannot queue until zones load.</span>
                <Button variant="outline" size="xs" onClick={onRetryZones}>
                  <RefreshCw />
                  Retry zones
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        )}

        <form ref={formRef} onSubmit={submit}>
          <div className="divide-y divide-ink/10">
            {rows.map((row, index) => {
              const rowErrors = errors[row.key];
              return (
                <div key={row.key} className="relative px-4 py-4 sm:px-5">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-[3px]"
                    style={{
                      background:
                        index % 3 === 0
                          ? '#B83A2E'
                          : index % 3 === 1
                            ? '#F0642D'
                            : '#17855B',
                      opacity: 0.65,
                    }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-6 min-w-6 items-center justify-center border border-ink/15 bg-fog px-1.5 font-mono text-[10px] tabular-nums text-ink">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-muted">
                        Consignment
                      </span>
                      {row.zoneId && zoneMap.get(row.zoneId) && (
                        <span className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-route sm:inline">
                          / {zoneMap.get(row.zoneId)}
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => removeRow(row.key)}
                      disabled={rows.length === 1 || submitting}
                      aria-label={`Remove consignment ${index + 1}`}
                      className="text-ink-muted hover:text-destructive"
                    >
                      <Trash2 />
                      Remove
                    </Button>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <Label htmlFor={`zone-${row.key}`} className="field-label">
                        Zone
                      </Label>
                      <Select
                        value={row.zoneId || undefined}
                        onValueChange={(value) => updateRow(row.key, 'zoneId', value)}
                        disabled={submitting || zonesLoading || Boolean(zonesError)}
                      >
                        <SelectTrigger
                          id={`zone-${row.key}`}
                          className="mt-1.5"
                          aria-invalid={Boolean(rowErrors?.zoneId) || undefined}
                          aria-required="true"
                        >
                          <SelectValue
                            placeholder={zonesLoading ? 'Loading zones\u2026' : 'Select zone'}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {zones.map((zone) => (
                            <SelectItem key={zone.id} value={zone.id}>
                              {zone.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="sm:col-span-4">
                      <Label htmlFor={`name-${row.key}`} className="field-label">
                        Receiver name
                      </Label>
                      <Input
                        id={`name-${row.key}`}
                        className="mt-1.5"
                        value={row.receiverName}
                        onChange={(event) => updateRow(row.key, 'receiverName', event.target.value)}
                        placeholder="Full name"
                        autoComplete="off"
                        maxLength={160}
                        aria-invalid={Boolean(rowErrors?.receiverName) || undefined}
                        aria-required="true"
                        disabled={submitting}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <Label htmlFor={`phone-${row.key}`} className="field-label">
                        Receiver phone
                      </Label>
                      <Input
                        id={`phone-${row.key}`}
                        className="mt-1.5"
                        type="tel"
                        inputMode="tel"
                        value={row.receiverPhone}
                        onChange={(event) => updateRow(row.key, 'receiverPhone', event.target.value)}
                        placeholder="Contact number"
                        autoComplete="off"
                        maxLength={40}
                        aria-invalid={Boolean(rowErrors?.receiverPhone) || undefined}
                        aria-required="true"
                        disabled={submitting}
                      />
                    </div>

                    <div className="sm:col-span-8">
                      <Label htmlFor={`address-${row.key}`} className="field-label">
                        Delivery address
                      </Label>
                      <Input
                        id={`address-${row.key}`}
                        className="mt-1.5"
                        value={row.receiverAddress}
                        onChange={(event) =>
                          updateRow(row.key, 'receiverAddress', event.target.value)
                        }
                        placeholder="Street, area, landmark"
                        autoComplete="off"
                        maxLength={500}
                        aria-invalid={Boolean(rowErrors?.receiverAddress) || undefined}
                        aria-required="true"
                        disabled={submitting}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <Label htmlFor={`area-${row.key}`} className="field-label">
                        Area
                      </Label>
                      <AreaInput
                        id={`area-${row.key}`}
                        className="mt-1.5"
                        value={row.area}
                        onChange={(value) => updateRow(row.key, 'area', value)}
                        zoneName={zoneMap.get(row.zoneId)}
                        disabled={submitting}
                        ariaInvalid={Boolean(rowErrors?.area)}
                        placeholder={row.zoneId ? 'Type an area' : 'Choose a zone first'}
                      />
                      {row.zoneId &&
                        row.area.trim() !== '' &&
                        !isKnownArea(zoneMap.get(row.zoneId), row.area) && (
                          <p className="mt-1.5 text-[11px] leading-relaxed text-destructive">
                            Pick a suggested area.
                          </p>
                        )}
                    </div>

                    <div className="sm:col-span-4">
                      <Label htmlFor={`payment-${row.key}`} className="field-label">
                        Payment
                      </Label>
                      <Select
                        value={row.paymentType}
                        onValueChange={(value) => setPaymentType(row.key, value as PaymentType)}
                        disabled={submitting}
                      >
                        <SelectTrigger id={`payment-${row.key}`} className="mt-1.5">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="COD">Cash on delivery</SelectItem>
                          <SelectItem value="PREPAID">Already paid</SelectItem>
                        </SelectContent>
                      </Select>
                      {row.paymentType === 'PREPAID' && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
                          Already paid. Rider collects nothing.
                        </p>
                      )}
                    </div>

                    {row.paymentType === 'COD' && (
                      <div className="sm:col-span-4">
                        <Label htmlFor={`cod-${row.key}`} className="field-label">
                          COD amount (BDT)
                        </Label>
                        <div className="relative mt-1.5">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[12px] text-ink-muted"
                          >
                            {'\u09f3'}
                          </span>
                          <MoneyInput
                            id={`cod-${row.key}`}
                            className="pl-7"
                            value={row.codAmount}
                            onValueChange={(value) => updateRow(row.key, 'codAmount', value)}
                            placeholder="0"
                            aria-invalid={Boolean(rowErrors?.codAmount) || undefined}
                            aria-required="true"
                            disabled={submitting}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {rowErrors && (
                    <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1" aria-live="polite">
                      {Object.entries(rowErrors).map(([field, message]) => (
                        <li
                          key={field}
                          className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.06em] text-destructive"
                        >
                          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-destructive" />
                          {FIELD_LABELS[field as keyof typeof FIELD_LABELS]}: {message}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-3 border-t border-dashed border-ink/10 pt-3">
                    <AttachmentPicker
                      value={row.attachments}
                      onChange={(attachments) => setRowAttachments(row.key, attachments)}
                      disabled={submitting}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className={cn(
              'flex flex-col gap-3 border-t border-ink/10 bg-fog/50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5',
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addRow}
                disabled={rows.length >= MAX_ROWS || submitting}
              >
                <Plus />
                Add consignment
              </Button>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
                {MAX_ROWS - rows.length} slots left
              </span>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Button type="submit" disabled={submitting || !formReady}>
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Queueing batch
                  </>
                ) : (
                  <>
                    Queue {rows.length} {rows.length === 1 ? 'parcel' : 'parcels'}
                  </>
                )}
              </Button>
              {!formReady && disabledHint && (
                <p className="max-w-[22rem] text-[11px] leading-relaxed text-ink-muted sm:text-right">
                  {disabledHint}
                </p>
              )}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
