'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AuthSplash } from '@/components/auth-splash';
import { getStoredUser, getToken, roleHome } from '@/lib/auth';

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getToken();
    const user = getStoredUser();
    if (token && user) {
      router.replace(roleHome(user.role));
      return;
    }
    setChecking(false);
    router.replace('/login');
  }, [router]);

  return <AuthSplash label={checking ? 'Checking your session' : 'Opening sign in'} />;
}
