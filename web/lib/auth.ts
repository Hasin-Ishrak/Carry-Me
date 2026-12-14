import type { AuthUser, Role } from './types';

const TOKEN_KEY = 'carry-me.access-token';
const USER_KEY = 'carry-me.user';

export const ROLE_HOME: Record<Role, string> = {
  ADMIN: '/admin',
  MERCHANT: '/merchant',
  RIDER: '/rider',
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Dispatch admin',
  MERCHANT: 'Merchant',
  RIDER: 'Rider',
};

export const ROLE_WORKSPACE: Record<
  Role,
  { title: string; nav: string; blurb: string }
> = {
  ADMIN: {
    title: 'Dispatch board',
    nav: 'Dispatch board',
    blurb: 'Routes, riders and intake exceptions under one roof.',
  },
  MERCHANT: {
    title: 'Merchant console',
    nav: 'Outbound manifest',
    blurb: 'Book consignments and read the daily close-out.',
  },
  RIDER: {
    title: 'Rider run',
    nav: 'Today\u2019s run',
    blurb: 'Your assigned stops, in route order.',
  },
};

export function isRole(value: unknown): value is Role {
  return value === 'ADMIN' || value === 'MERCHANT' || value === 'RIDER';
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser> | null;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.name !== 'string' ||
      !isRole(parsed.role)
    ) {
      return null;
    }
    return {
      id: parsed.id,
      name: parsed.name,
      email: parsed.email,
      role: parsed.role,
      zoneId: typeof parsed.zoneId === 'string' ? parsed.zoneId : null,
      zoneName: typeof parsed.zoneName === 'string' ? parsed.zoneName : null,
      phone: typeof parsed.phone === 'string' ? parsed.phone : null,
      businessName: typeof parsed.businessName === 'string' ? parsed.businessName : null,
      businessType: typeof parsed.businessType === 'string' ? parsed.businessType : null,
      businessDetails:
        typeof parsed.businessDetails === 'string' ? parsed.businessDetails : null,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
    };
  } catch {
    return null;
  }
}

export function setSession(accessToken: string, user: AuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_KEY, accessToken);
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Storage can be unavailable in private browsing; the session simply won't persist.
  }
}

/**
 * Persists profile edits without dropping the existing session fields.
 * AppShell listens for the update event so the sidebar refreshes immediately.
 */
export function saveStoredUser(user: AuthUser): AuthUser {
  if (typeof window === 'undefined') return user;
  const current = getStoredUser();
  const next: AuthUser = {
    ...current,
    ...user,
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  try {
    window.localStorage.setItem(USER_KEY, JSON.stringify(next));
    window.dispatchEvent(
      new CustomEvent<AuthUser>('carry-me:user-updated', { detail: next }),
    );
  } catch {
    // Nothing else to do; the page still holds the fresh values in memory.
  }
  return next;
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // Nothing else to do.
  }
}

export function roleHome(role: Role): string {
  return ROLE_HOME[role];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
