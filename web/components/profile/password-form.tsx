'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { CircleAlert, Loader2, KeyRound } from 'lucide-react';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '@/lib/api';

const MIN_LENGTH = 4;

export function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const newTooShort = newPassword.length > 0 && newPassword.length < MIN_LENGTH;
  const confirmMismatch = confirmPassword.length > 0 && confirmPassword !== newPassword;

  const canSave = useMemo(
    () =>
      currentPassword.length > 0 &&
      newPassword.length >= MIN_LENGTH &&
      confirmPassword === newPassword,
    [currentPassword, newPassword, confirmPassword],
  );

  const disabledHint = !currentPassword
    ? 'Enter your current password.'
    : newPassword.length < MIN_LENGTH
      ? `New password needs at least ${MIN_LENGTH} characters.`
      : confirmPassword !== newPassword
        ? 'Confirm the new password to save.'
        : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !canSave) return;

    setSaving(true);
    setError(null);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated');
    } catch (cause) {
      const message = errorMessage(cause);
      setError(message);
      toast.error('Password not changed', { description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-ink/10 bg-white">
      <CardHeader className="pb-4 sm:pb-4">
        <p className="eyebrow mb-2">Security</p>
        <CardTitle>Change password</CardTitle>
        <CardDescription>
          Use at least {MIN_LENGTH} characters. You stay signed in on this device after the change.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-5" noValidate>
          {error && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Password not changed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="password-current" className="field-label">
                Current password
              </Label>
              <Input
                id="password-current"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                disabled={saving}
                autoComplete="current-password"
                aria-required="true"
                maxLength={200}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password-new" className="field-label">
                New password
              </Label>
              <Input
                id="password-new"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                disabled={saving}
                autoComplete="new-password"
                aria-required="true"
                aria-invalid={newTooShort}
                aria-describedby={newTooShort ? 'password-new-error' : 'password-new-hint'}
                maxLength={200}
              />
              {newTooShort ? (
                <p id="password-new-error" className="text-[11px] leading-relaxed text-destructive">
                  Use at least {MIN_LENGTH} characters.
                </p>
              ) : (
                <p id="password-new-hint" className="text-[11px] leading-relaxed text-ink-muted">
                  Minimum {MIN_LENGTH} characters.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password-confirm" className="field-label">
                Confirm new password
              </Label>
              <Input
                id="password-confirm"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                disabled={saving}
                autoComplete="new-password"
                aria-required="true"
                aria-invalid={confirmMismatch}
                aria-describedby={confirmMismatch ? 'password-confirm-error' : undefined}
                maxLength={200}
              />
              {confirmMismatch && (
                <p
                  id="password-confirm-error"
                  className="text-[11px] leading-relaxed text-destructive"
                >
                  Passwords do not match.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-start justify-end gap-2 border-t border-dashed border-ink/15 pt-4">
            <div className="flex flex-col items-end gap-1.5">
              <Button type="submit" size="sm" disabled={saving || !canSave}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Updating
                  </>
                ) : (
                  <>
                    <KeyRound />
                    Update password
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
