'use client';

import { useState, type FormEvent } from 'react';
import { CircleAlert, Loader2, Pencil, X } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { parcelTrackingNo } from '@/lib/status';
import type { Parcel, UpdateParcelInput } from '@/lib/types';

export function EditParcelPanel({
  parcel,
  onClose,
  onSaved,
}: {
  parcel: Parcel;
  onClose: () => void;
  onSaved: (updated: Parcel) => void;
}) {
  const [receiverName, setReceiverName] = useState(parcel.receiverName ?? '');
  const [receiverPhone, setReceiverPhone] = useState(parcel.receiverPhone ?? '');
  const [receiverAddress, setReceiverAddress] = useState(parcel.receiverAddress ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (!receiverName.trim() || !receiverPhone.trim() || !receiverAddress.trim()) {
      setError('Receiver name, phone and address are all required.');
      return;
    }

    setSaving(true);
    setError(null);
    const input: UpdateParcelInput = {
      receiverName: receiverName.trim(),
      receiverPhone: receiverPhone.trim(),
      receiverAddress: receiverAddress.trim(),
    };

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
              Only receiver details can change while this parcel is pending. COD is
              locked at {formatMoney(parcel.codAmount)}.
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
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-dashed border-ink/15 pt-4">
            <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="animate-spin" />
                  Saving
                </>
              ) : (
                'Save receiver details'
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
