'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';

import { AuthSplash } from '@/components/auth-splash';
import { Brand } from '@/components/brand';
import { RouteMotif } from '@/components/route-motif';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, ApiError, errorMessage } from '@/lib/api';
import { getStoredUser, getToken, roleHome, setSession } from '@/lib/auth';
import { monthStamp } from '@/lib/format';

export default function LoginPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailValue = email.trim();
  // Shape check only: the server remains the authority on whether the account exists.
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue);
  const canSubmit = emailValid && password.length > 0;

  useEffect(() => {
    const token = getToken();
    const user = getStoredUser();
    if (token && user) {
      router.replace(roleHome(user.role));
      return;
    }
    setChecking(false);
  }, [router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !canSubmit) return;

    setSubmitting(true);
    setError(null);
    try {
      const response = await api.login(email.trim(), password);
      if (!response?.accessToken || !response.user?.role) {
        throw new Error('The dispatch service returned an incomplete session. Try again.');
      }
      setSession(response.accessToken, response.user);
      router.replace(roleHome(response.user.role));
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'Email or password is incorrect. Check the address and try again.'
          : errorMessage(cause),
      );
      setSubmitting(false);
    }
  }

  if (checking) {
    return <AuthSplash label="Checking your session" />;
  }

  // CONCEPT: Ambient route motion is reserved for this entry screen; the dispatch dashboards stay still.
  return (
    <main className="min-h-screen min-[960px]:grid min-[960px]:grid-cols-[1.08fr_0.92fr]">
      <section className="relative flex flex-col overflow-hidden bg-ink px-6 pb-9 pt-7 text-fog sm:px-10 min-[960px]:min-h-screen min-[960px]:px-14 min-[960px]:pb-12 min-[960px]:pt-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-ink-grid bg-grid opacity-50"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-route/20 blur-[110px]"
        />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Brand variant="light" href={undefined} />
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-fog/30 sm:block">
            CM / {monthStamp()}
          </span>
        </div>

        <div className="relative z-10 mt-8 max-w-[540px] min-[960px]:mt-20">
          <p className="eyebrow-light">Dispatch operating desk</p>
          <h1 className="mt-4 font-display text-[2.45rem] font-semibold leading-[0.98] tracking-[-0.035em] sm:text-6xl">
            Every parcel
            <br />
            has a line.
            <span className="ml-2 inline-block h-2.5 w-2.5 translate-y-[-0.55rem] rounded-full bg-signal sm:h-3 sm:w-3" />
          </h1>
          <p className="mt-5 hidden max-w-md text-[15px] leading-relaxed text-fog/60 sm:block">
            One desk for merchant intake, rider runs and the last mile. Book the
            manifest, read the route, close the day.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="relative z-0 -mx-6 mt-5 h-[150px] overflow-hidden sm:-mx-10 sm:h-[170px] min-[960px]:mx-0 min-[960px]:mt-8 min-[960px]:h-auto min-[960px]:min-h-[220px] min-[960px]:flex-1"
        >
          <RouteMotif className="pointer-events-none absolute -right-20 bottom-0 h-[200px] w-[350px] opacity-65 sm:-right-16 sm:h-[240px] sm:w-[410px] min-[960px]:right-0 min-[960px]:h-[300px] min-[960px]:w-[520px]" />
        </div>

        <div className="relative z-10 mt-6 grid max-w-lg grid-cols-3 gap-4 border-y border-fog/10 py-4 min-[960px]:mt-0">
          {[
            ['01', 'Book intake'],
            ['02', 'Move the route'],
            ['03', 'Prove delivery'],
          ].map(([number, label]) => (
            <div key={number}>
              <p className="font-mono text-[9px] tracking-[0.18em] text-fog/35">{number}</p>
              <p className="mt-1.5 text-[12px] font-medium text-fog/75">{label}</p>
            </div>
          ))}
        </div>

        <div className="relative z-10 mt-4 flex items-end justify-between gap-4">
          <p className="max-w-[11rem] font-mono text-[9px] uppercase leading-relaxed tracking-[0.16em] text-fog/40">
            Route-aware intake
            <br />
            Zone-scoped dispatch
          </p>
          <span aria-hidden="true" className="barcode h-3 w-16 text-fog/25" />
        </div>
      </section>

      <section className="flex min-h-[60vh] items-center justify-center bg-fog px-5 py-12 sm:px-8 min-[960px]:min-h-screen min-[960px]:px-10">
        <div className="w-full max-w-[390px]">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Operator access</p>
            <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-muted">
              Secure desk
            </span>
          </div>
          <h2 className="mt-3 font-display text-[2rem] font-semibold leading-tight tracking-[-0.025em] text-ink">
            Sign in to the desk
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Use the credentials issued by your dispatch administrator.
          </p>

          <div className="mt-7 border border-ink/10 bg-white p-5 shadow-desk sm:p-7">
            <form onSubmit={onSubmit} className="space-y-5" noValidate={false}>
              {error && (
                <Alert variant="destructive">
                  <AlertTitle>Could not sign in</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="email" className="field-label">
                  Email address
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="operator@carryme.test"
                  aria-invalid={Boolean(error) || undefined}
                  disabled={submitting}
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="field-label">
                    Password
                  </Label>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
                    Case sensitive
                  </span>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    aria-invalid={Boolean(error) || undefined}
                    disabled={submitting}
                    className="h-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-1 disabled:opacity-50"
                    disabled={submitting}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={submitting || !canSubmit}>
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Signing in
                  </>
                ) : (
                  <>
                    Enter dispatch desk
                    <ArrowRight />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-5 flex items-start gap-2 border-t border-dashed border-ink/15 pt-4">
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />
              <p className="text-[12px] leading-relaxed text-ink-muted">
                Accounts are created by a dispatch administrator. There is no
                self-registration.
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-muted">
              Authorised operators only
            </p>
            <div aria-hidden="true" className="flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-route" />
              <span className="h-px w-8 border-t border-dashed border-ink/25" />
              <span className="h-1 w-1 rounded-full bg-signal" />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
