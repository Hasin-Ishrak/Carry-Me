'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { clearSession, getStoredUser, getToken, roleHome } from '@/lib/auth';
import type { AuthUser, Role } from '@/lib/types';

interface GuardResult {
  user: AuthUser | null;
  ready: boolean;
}

/**
 * Client-side session guard. localStorage is read after mount to avoid
 * hydration mismatches; the page shows a branded splash until then.
 */
export function useAuthGuard(requiredRole?: Role): GuardResult {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getToken();
    const stored = getStoredUser();

    if (!token || !stored) {
      clearSession();
      router.replace('/login');
      return;
    }

    if (requiredRole && stored.role !== requiredRole) {
      router.replace(roleHome(stored.role));
      return;
    }

    setUser(stored);
    setReady(true);
  }, [requiredRole, router]);

  useEffect(() => {
    const onUnauthorized = () => {
      clearSession();
      router.replace('/login');
    };
    window.addEventListener('carry-me:unauthorized', onUnauthorized);
    return () => window.removeEventListener('carry-me:unauthorized', onUnauthorized);
  }, [router]);

  return { user, ready };
}
