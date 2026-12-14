'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { CircleAlert, Loader2 } from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { AuthSplash } from '@/components/auth-splash';
import { PageHeader } from '@/components/page-header';
import { PasswordForm } from '@/components/profile/password-form';
import { ProfileForm } from '@/components/profile/profile-form';
import { SectionHeading } from '@/components/section-heading';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useAuthGuard } from '@/hooks/use-auth-guard';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { api, errorMessage } from '@/lib/api';
import { ROLE_LABEL } from '@/lib/auth';
import type { Role, User } from '@/lib/types';

const ROLE_PROFILE_COPY: Record<Role, string> = {
  ADMIN:
    'Keep your dispatch identity current. Your name and photo show on assignments and activity records.',
  MERCHANT:
    'Keep the business identity and contact number your consignments carry. Changes apply to new bookings.',
  RIDER:
    'Keep your contact number current and manage your delivery region. Assigned parcels stay with you.',
};

function ProfileSkeleton() {
  return (
    <Card aria-busy="true" aria-live="polite">
      <CardHeader className="pb-4 sm:pb-4">
        <p className="eyebrow mb-2">Identity</p>
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
            Loading profile
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="h-16 w-16 animate-pulse bg-ink/[0.06]" />
        <div className="h-10 w-full animate-pulse bg-ink/[0.06]" />
        <div className="h-10 w-full animate-pulse bg-ink/[0.06]" />
      </CardContent>
    </Card>
  );
}

export default function ProfilePage() {
  const { user, ready } = useAuthGuard();
  const reducedMotion = usePrefersReducedMotion();
  const [profile, setProfile] = useState<User | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoadError(null);

    api
      .me()
      .then((fresh) => {
        if (!cancelled) setProfile(fresh);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        // A stale stored profile still beats an empty page; the forms can save over it.
        setProfile(user);
        setLoadError(errorMessage(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (reducedMotion || !profile) return;
    const root = rootRef.current;
    if (!root) return;

    const sections = root.querySelectorAll<HTMLElement>('[data-profile-section]');
    if (sections.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        sections,
        { y: 14, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.42,
          ease: 'power2.out',
          stagger: 0.08,
          clearProps: 'transform,opacity',
        },
      );
    }, root);

    return () => ctx.revert();
  }, [profile, reducedMotion]);

  if (!ready || !user) {
    return <AuthSplash label="Opening your profile" />;
  }

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Account / Profile"
        title="Edit profile"
        description={ROLE_PROFILE_COPY[user.role]}
      >
        <p className="mt-5 flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
          <span>{user.email}</span>
          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-signal" />
          <span>{ROLE_LABEL[user.role]}</span>
        </p>
      </PageHeader>

      <div ref={rootRef} className="mt-8 space-y-9">
        {!profile ? (
          <ProfileSkeleton />
        ) : (
          <>
            {loadError && (
              <Alert variant="warning">
                <CircleAlert />
                <AlertTitle>Showing your last saved profile</AlertTitle>
                <AlertDescription>
                  {loadError} Refresh the page to pull the latest copy.
                </AlertDescription>
              </Alert>
            )}

            <section data-profile-section aria-labelledby="profile-identity-heading">
              <SectionHeading
                id="profile-identity-heading"
                eyebrow="Identity"
                title="Account details"
                description="Update the details people see when they work with you. Save is enabled once a field changes."
              />
              <div className="mt-4">
                <ProfileForm user={profile} />
              </div>
            </section>

            <section data-profile-section aria-labelledby="profile-password-heading">
              <SectionHeading
                id="profile-password-heading"
                eyebrow="Security"
                title="Password"
                description="Change the password you use to sign in to the dispatch desk."
              />
              <div className="mt-4">
                <PasswordForm />
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
