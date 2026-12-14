'use client';

import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { CircleAlert, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';

import { AvatarUploader } from '@/components/profile/avatar-uploader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useApiResource } from '@/hooks/use-api-resource';
import { api, errorMessage } from '@/lib/api';
import { saveStoredUser } from '@/lib/auth';
import type { AuthUser, UpdateProfileInput, User, Zone } from '@/lib/types';

interface ProfileValues {
  name: string;
  phone: string;
  businessName: string;
  businessType: string;
  businessDetails: string;
  zoneId: string;
}

const VALUE_KEYS: (keyof ProfileValues)[] = [
  'name',
  'phone',
  'businessName',
  'businessType',
  'businessDetails',
  'zoneId',
];

function toValues(user: AuthUser): ProfileValues {
  return {
    name: user.name ?? '',
    phone: user.phone ?? '',
    businessName: user.businessName ?? '',
    businessType: user.businessType ?? '',
    businessDetails: user.businessDetails ?? '',
    zoneId: user.zoneId ?? '',
  };
}

export function ProfileForm({ user }: { user: AuthUser }) {
  const [values, setValues] = useState<ProfileValues>(() => toValues(user));
  const [baseline, setBaseline] = useState<ProfileValues>(() => toValues(user));
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? '');
  const [nameTouched, setNameTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadZones = useCallback(
    () => (user.role === 'RIDER' ? api.listZones() : Promise.resolve<Zone[]>([])),
    [user.role],
  );
  const zones = useApiResource<Zone[]>(loadZones, []);

  const zoneOptions = useMemo(() => {
    const options = zones.data.map((zone) => ({ id: zone.id, name: zone.name }));
    if (values.zoneId && !options.some((option) => option.id === values.zoneId)) {
      options.unshift({ id: values.zoneId, name: user.zoneName ?? 'Current region' });
    }
    return options;
  }, [zones.data, values.zoneId, user.zoneName]);

  const normalized = useMemo<ProfileValues>(
    () => ({
      name: values.name.trim(),
      phone: values.phone.trim(),
      businessName: values.businessName.trim(),
      businessType: values.businessType.trim(),
      businessDetails: values.businessDetails.trim(),
      zoneId: values.zoneId,
    }),
    [values],
  );

  const valid = normalized.name.length > 0;
  const dirty = VALUE_KEYS.some((key) => normalized[key] !== baseline[key]);
  const showNameError = nameTouched && !valid;
  const disabledHint = !valid
    ? 'Add your name to save.'
    : !dirty
      ? 'Change a field to enable save.'
      : null;

  function setField<K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function reset() {
    setValues(baseline);
    setNameTouched(false);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNameTouched(true);
    if (saving || !dirty || !valid) return;

    const input: UpdateProfileInput = {};
    if (normalized.name !== baseline.name) input.name = normalized.name;
    if (normalized.phone !== baseline.phone) input.phone = normalized.phone;

    if (user.role === 'MERCHANT') {
      if (normalized.businessName !== baseline.businessName) {
        input.businessName = normalized.businessName;
      }
      if (normalized.businessType !== baseline.businessType) {
        input.businessType = normalized.businessType;
      }
      if (normalized.businessDetails !== baseline.businessDetails) {
        input.businessDetails = normalized.businessDetails;
      }
    }

    if (user.role === 'RIDER' && normalized.zoneId && normalized.zoneId !== baseline.zoneId) {
      input.zoneId = normalized.zoneId;
    }

    setSaving(true);
    setError(null);
    try {
      const updated: User = await api.updateMe(input);
      const fresh = toValues(updated);
      setValues(fresh);
      setBaseline(fresh);
      setAvatarUrl(updated.avatarUrl ?? '');
      saveStoredUser(updated);
      toast.success('Profile saved');
    } catch (cause) {
      const message = errorMessage(cause);
      setError(message);
      toast.error('Profile not saved', { description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-ink/10 bg-white">
      <CardHeader className="pb-4 sm:pb-4">
        <p className="eyebrow mb-2">Identity</p>
        <CardTitle>
          {user.role === 'MERCHANT'
            ? 'Business profile'
            : user.role === 'RIDER'
              ? 'Rider profile'
              : 'Dispatch profile'}
        </CardTitle>
        <CardDescription>
          {user.role === 'MERCHANT'
            ? 'These details identify your business on every consignment and close-out report.'
            : user.role === 'RIDER'
              ? 'Dispatch uses these details to reach you while a parcel is on your run.'
              : 'Your name and photo appear on dispatch activity and assignment records.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-5" noValidate>
          <AvatarUploader
            name={values.name || user.name}
            avatarUrl={avatarUrl}
            onUploaded={(updated) => setAvatarUrl(updated.avatarUrl ?? '')}
          />

          {error && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Could not save changes</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name" className="field-label">
                Full name
              </Label>
              <Input
                id="profile-name"
                value={values.name}
                onChange={(event) => setField('name', event.target.value)}
                onBlur={() => setNameTouched(true)}
                disabled={saving}
                aria-required="true"
                aria-invalid={showNameError}
                aria-describedby={showNameError ? 'profile-name-error' : undefined}
                autoComplete="name"
                maxLength={120}
              />
              {showNameError && (
                <p id="profile-name-error" className="text-[11px] leading-relaxed text-destructive">
                  Enter your name to save.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-phone" className="field-label">
                Phone
              </Label>
              <Input
                id="profile-phone"
                type="tel"
                value={values.phone}
                onChange={(event) => setField('phone', event.target.value)}
                disabled={saving}
                autoComplete="tel"
                maxLength={40}
                placeholder="Optional"
                aria-describedby="profile-phone-hint"
              />
              <p id="profile-phone-hint" className="text-[11px] leading-relaxed text-ink-muted">
                Optional. Used when a delivery needs a call.
              </p>
            </div>

            {user.role === 'MERCHANT' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-business-name" className="field-label">
                    Business or institution name
                  </Label>
                  <Input
                    id="profile-business-name"
                    value={values.businessName}
                    onChange={(event) => setField('businessName', event.target.value)}
                    disabled={saving}
                    autoComplete="organization"
                    maxLength={160}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="profile-business-type" className="field-label">
                    Business type
                  </Label>
                  <Input
                    id="profile-business-type"
                    value={values.businessType}
                    onChange={(event) => setField('businessType', event.target.value)}
                    disabled={saving}
                    maxLength={80}
                    placeholder="Retail, pharmacy, institution"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="profile-business-details" className="field-label">
                    Business details
                  </Label>
                  <Textarea
                    id="profile-business-details"
                    value={values.businessDetails}
                    onChange={(event) => setField('businessDetails', event.target.value)}
                    disabled={saving}
                    rows={4}
                    maxLength={1000}
                    placeholder="Pickup hours, floor or dock notes, regular sender name."
                  />
                  <p className="text-[11px] leading-relaxed text-ink-muted">
                    {values.businessDetails.trim().length}/1000 characters
                  </p>
                </div>
              </>
            )}

            {user.role === 'RIDER' && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="profile-zone" className="field-label">
                  Delivery region
                </Label>
                <Select
                  value={values.zoneId || undefined}
                  onValueChange={(next) => setField('zoneId', next)}
                  disabled={saving || zones.loading}
                >
                  <SelectTrigger id="profile-zone" aria-describedby="profile-zone-hint">
                    <SelectValue placeholder={zones.loading ? 'Loading regions' : 'Choose a region'} />
                  </SelectTrigger>
                  <SelectContent>
                    {zoneOptions.map((zone) => (
                      <SelectItem key={zone.id} value={zone.id}>
                        {zone.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p id="profile-zone-hint" className="text-[11px] leading-relaxed text-ink-muted">
                  Existing assigned parcels stay visible after a region change.
                </p>
                {zones.error && (
                  <Alert variant="warning" className="mt-2">
                    <CircleAlert />
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>{zones.error}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => void zones.reload()}
                        disabled={zones.loading}
                      >
                        Retry
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-start justify-end gap-2 border-t border-dashed border-ink/15 pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={reset}
              disabled={saving || !dirty}
              className="mr-auto"
            >
              Discard changes
            </Button>
            <div className="flex flex-col items-end gap-1.5">
              <Button type="submit" size="sm" disabled={saving || !dirty || !valid}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Saving
                  </>
                ) : (
                  <>
                    <Save />
                    Save profile
                  </>
                )}
              </Button>
              {!saving && disabledHint && (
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
