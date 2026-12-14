'use client';

import { useState, type FormEvent } from 'react';
import { CircleAlert, Loader2, Pencil, X } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatMoney } from '@/lib/format';
import { parcelTrackingNo, paymentTypeOf } from '@/lib/status';
import type { Parcel, PaymentType, UpdateParcelInput } from '@/lib/types';
import { useApiResource } from '@/hooks/use-api-resource';

import { AreaInput } from './area-input';

function codString(value: number | string | null | undefined): string {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? String(Math.round(amount)) : '0';
}

export function EditParcelPanel({
  parcel,
  onClose,
  onSaved,
}: {
  parcel: Parcel;
  onClose: () => void;
  onSaved: (updated: Parcel) => void;
}) {
  const zones = useApiResource(api.listZones, []);
  const initialPaymentType = paymentTypeOf(parcel);
  const [receiverName, setReceiverName] = useState(parcel.receiverName ?? '');
  const [receiverPhone, setReceiverPhone] = useState(parcel.receiverPhone ?? '');
  const [receiverAddress, setReceiverAddress] = useState(parcel.receiverAddress ?? '');
  const [area, setArea] = useState(parcel.area ?? '');
  const [paymentType, setPaymentType] = useState<PaymentType>(initialPaymentType);
  const [codAmount, setCodAmount] = useState(
    initialPaymentType === 'COD' ? codString(parcel.codAmount) : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const zoneName =
    parcel.zone?.name ??
    zones.data.find((zone) => zone.id === parcel.zoneId)?.name ??
    null;

  const original = {
    receiverName: (parcel.receiverName ?? '').trim(),
    receiverPhone: (parcel.receiverPhone ?? '').trim(),
    receiverAddress: (parcel.receiverAddress ?? '').trim(),
    area: (parcel.area ?? '').trim(),
    paymentType: initialPaymentType,
    codAmount: Math.max(0, Math.round(Number(parcel.codAmount) || 0)),
  };
  const next = {
    receiverName: receiverName.trim(),
    receiverPhone: receiverPhone.trim(),
    receiverAddress: receiverAddress.trim(),
    area: area.trim(),
    paymentType,
    codAmount: Math.max(0, Math.round(Number(codAmount) || 0)),
  };

  const missing: string[] = [];
  if (!next.receiverName) missing.push('receiver name');
  if (!next.receiverPhone) missing.push('receiver phone');
  if (!next.receiverAddress) missing.push('delivery address');

  const codValid =
    paymentType === 'PREPAID' ||
    (codAmount.trim() !== '' &&
      Number.isFinite(Number(codAmount)) &&
      Number(codAmount) >= 0 &&
      Number.isInteger(Number(codAmount)));

  // While zones load the zone name is unknown, so a stored area is not judged.
  const areaInvalid =
    next.area !== '' &&
    !zones.loading &&
    Boolean(zoneName) &&
    !isKnownArea(zoneName, next.area);

  const changed =
    next.receiverName !== original.receiverName ||
    next.receiverPhone !== original.receiverPhone ||
    next.receiverAddress !== original.receiverAddress ||
    next.area !== original.area ||
    paymentType !== original.paymentType ||
    (paymentType === 'COD' && next.codAmount !== original.codAmount);
  const canSave = missing.length === 0 && codValid && !areaInvalid && changed;
  const disabledHint =
    missing.length > 0
      ? `Add ${missing.join(', ')} to save.`
      : !codValid
        ? 'Add a COD amount (0 is allowed).'
        : areaInvalid
          ? 'Pick a suggested area.'
          : !changed
            ? 'Change a detail to enable save.'
            : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (missing.length > 0) {
      setError('Receiver name, phone and address are all required.');
      return;
    }
    if (!codValid) {
      setError('Add a COD amount (0 is allowed).');
      return;
    }
    if (areaInvalid) {
      setError('Pick a suggested area.');
      return;
    }
    if (!changed) return;

    const input: UpdateParcelInput = {};
    if (next.receiverName !== original.receiverName) {
      input.receiverName = next.receiverName;
    }
    if (next.receiverPhone !== original.receiverPhone) {
      input.receiverPhone = next.receiverPhone;
    }
    if (next.receiverAddress !== original.receiverAddress) {
      input.receiverAddress = next.receiverAddress;
    }
    if (next.area !== original.area) {
      input.area = next.area === '' ? null : next.area;
    }
    if (paymentType !== original.paymentType) {
      input.paymentType = paymentType;
    }
    if (paymentType === 'PREPAID') {
      // Prepaid collects nothing; the hidden amount is normalised to zero.
      if (original.paymentType !== 'PREPAID' || original.codAmount !== 0) {
        input.codAmount = 0;
      }
    } else if (
      paymentType !== original.paymentType ||
      next.codAmount !== original.codAmount
    ) {
      input.codAmount = next.codAmount;
    }

    if (Object.keys(input).length === 0) return;

    setSaving(true);
    setError(null);

    try {
      const response = await api.updateParcel(parcel.id, input);
      onSaved({
        ...parcel,
        ...(response && typeof response === 'object' ? response : {}),
        ...input,
      });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  const displayCod =
    paymentType === 'COD' ? (codAmount.trim() === '' ? 0 : Number(codAmount)) : 0;

  return (
    <Card className="border-route/20 bg-white">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow mb-2">Amend waybill</p>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <Pencil className="h-4 w-4 text-route" />
              <span className="font-mono text-sm font-medium">
                {parcelTrackingNo(parcel)}
              </span>
            </CardTitle>
            <CardDescription className="mt-1.5">
              Receiver details, area and payment can change while this parcel is pending.{' '}
              {paymentType === 'PREPAID'
                ? 'Prepaid \u2014 the rider collects nothing.'
                : `Cash on delivery \u2014 rider collects ${formatMoney(displayCod)}.`}
            </CardDescription>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close edit panel">
            <X />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Could not save changes</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name" className="field-label">
                Receiver name
              </Label>
              <Input
                id="edit-name"
                value={receiverName}
                onChange={(event) => setReceiverName(event.target.value)}
                disabled={saving}
                aria-required="true"
                autoComplete="off"
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-phone" className="field-label">
                Receiver phone
              </Label>
              <Input
                id="edit-phone"
                type="tel"
                value={receiverPhone}
                onChange={(event) => setReceiverPhone(event.target.value)}
                disabled={saving}
                aria-required="true"
                autoComplete="off"
                maxLength={40}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-area" className="field-label">
                Area
              </Label>
              <AreaInput
                id="edit-area"
                value={area}
                onChange={setArea}
                zoneName={zoneName}
                disabled={saving}
                ariaInvalid={areaInvalid}
                placeholder="Type an area"
              />
              {areaInvalid && (
                <p className="text-[11px] leading-relaxed text-destructive">
                  Pick a suggested area.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-payment" className="field-label">
                Payment
              </Label>
              <Select
                value={paymentType}
                onValueChange={(value) => setPaymentType(value as PaymentType)}
                disabled={saving}
              >
                <SelectTrigger id="edit-payment">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COD">Cash on delivery</SelectItem>
                  <SelectItem value="PREPAID">Already paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-address" className="field-label">
                Delivery address
              </Label>
              <Input
                id="edit-address"
                value={receiverAddress}
                onChange={(event) => setReceiverAddress(event.target.value)}
                disabled={saving}
                aria-required="true"
                autoComplete="off"
                maxLength={500}
              />
            </div>
            {paymentType === 'COD' && (
              <div className="space-y-1.5">
                <Label htmlFor="edit-cod" className="field-label">
                  COD amount (BDT)
                </Label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[12px] text-ink-muted"
                  >
                    {'\u09f3'}
                  </span>
                  <MoneyInput
                    id="edit-cod"
                    className="pl-7"
                    value={codAmount}
                    onValueChange={setCodAmount}
                    placeholder="0"
                    disabled={saving}
                    aria-required="true"
                  />
                </div>
              </div>
            )}
            {paymentType === 'PREPAID' && (
              <p className="self-end text-[11px] leading-relaxed text-ink-muted sm:col-span-2">
                Prepaid. The rider collects nothing.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-start justify-end gap-2 border-t border-dashed border-ink/15 pt-4">
            <div className="mr-auto flex flex-col gap-1">
              <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <Button type="submit" size="sm" disabled={saving || !canSave}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Saving
                  </>
                ) : (
                  'Save changes'
                )}
              </Button>
              {!canSave && disabledHint && (
                <p className="text-right text-[11px] leading-relaxed text-ink-muted">
                  {disabledHint}
                </p>
              )}
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
