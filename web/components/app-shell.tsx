'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';

import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { clearSession, initials, ROLE_LABEL, ROLE_WORKSPACE, roleHome } from '@/lib/auth';
import { formatLongDate, monthStamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AuthUser, Role } from '@/lib/types';

const NAV_ICON: Record<Role, typeof LayoutDashboard> = {
  ADMIN: LayoutDashboard,
  MERCHANT: ClipboardList,
  RIDER: Truck,
};

function NavItem({
  role,
  active,
  onNavigate,
}: {
  role: Role;
  active: boolean;
  onNavigate?: () => void;
}) {
  const Icon = NAV_ICON[role];
  const workspace = ROLE_WORKSPACE[role];

  return (
    <Link
      href={roleHome(role)}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 border border-transparent px-3 py-2.5 text-[13px] font-medium transition-colors',
        active
          ? 'border-fog/15 bg-white/[0.07] text-fog'
          : 'text-fog/60 hover:bg-white/[0.04] hover:text-fog',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-y-2 left-0 w-0.5',
          active ? 'bg-signal' : 'bg-transparent group-hover:bg-fog/30',
        )}
      />
      <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-fog' : 'text-fog/45')} />
      <span className="flex-1">{workspace.nav}</span>
      <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-fog/50">
        {role === 'ADMIN' ? 'INT' : role === 'MERCHANT' ? 'OPS' : 'RUN'}
      </span>
    </Link>
  );
}

function SidebarBody({
  user,
  pathname,
  onNavigate,
  onLogout,
}: {
  user: AuthUser;
  pathname: string;
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const workspace = ROLE_WORKSPACE[user.role];

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Brand variant="light" href={roleHome(user.role)} />
      </div>
      <div className="px-5">
        <div className="route-rule-light" />
      </div>

      <div className="px-5 pt-6">
        <p className="eyebrow-light mb-2">Workspace</p>
        <p className="font-display text-xl font-semibold leading-tight tracking-tight text-fog">
          {workspace.title}
        </p>
        <p className="mt-1.5 text-[12px] leading-relaxed text-fog/60">{workspace.blurb}</p>
      </div>

      <nav aria-label="Primary" className="mt-6 px-3">
        <p className="eyebrow-light mb-2 px-3">Navigation</p>
        <NavItem role={user.role} active={pathname.startsWith(roleHome(user.role))} onNavigate={onNavigate} />
      </nav>

      <div className="mt-auto p-4">
        <div className="border border-fog/15 bg-white/[0.03] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow-light">Session</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-delivery">
              <span className="h-1.5 w-1.5 rounded-full bg-delivery" />
              Online
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-fog/20 bg-fog/10 font-mono text-[10px] font-medium text-fog">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-fog">{user.name}</p>
              <p className="truncate font-mono text-[9px] uppercase tracking-[0.1em] text-fog/45">
                {ROLE_LABEL[user.role]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-between border-t border-fog/10 pt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-fog/55 transition-colors hover:text-fog focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            Sign out
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between px-1">
          <span className="font-mono text-[8px] uppercase tracking-[0.22em] text-fog/25">
            CM / {monthStamp()}
          </span>
          <span aria-hidden="true" className="barcode h-3 w-12 text-fog/25" />
        </div>
      </div>
    </div>
  );
}

export function AppShell({ user, children }: { user: AuthUser; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const logout = () => {
    clearSession();
    router.replace('/login');
  };

  return (
    <div className="min-h-screen lg:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:border focus:border-route focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-route"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-screen w-[268px] shrink-0 overflow-y-auto bg-ink text-fog lg:flex lg:flex-col">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-ink-grid bg-grid opacity-40" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 top-1/4 h-52 w-52 rounded-full bg-route/10 blur-3xl" />
        <div className="relative flex h-full flex-col">
          <SidebarBody user={user} pathname={pathname} onLogout={logout} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-ink/10 bg-fog/90 backdrop-blur supports-[backdrop-filter]:bg-fog/75">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-9 w-9 items-center justify-center border border-ink/15 bg-white text-ink transition-colors hover:bg-fog focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2 lg:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <div className="lg:hidden">
              <Brand compact href={roleHome(user.role)} />
            </div>

            <div className="hidden min-w-0 lg:block">
              <p className="eyebrow text-[9px]">{ROLE_LABEL[user.role]} / Desk</p>
              <p className="mt-1 truncate font-display text-[15px] font-semibold leading-none text-ink">
                {ROLE_WORKSPACE[user.role].title}
              </p>
            </div>

            <div className="ml-auto flex items-center gap-3 sm:gap-4">
              <p className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted sm:flex">
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-signal" />
                {formatLongDate(new Date())}
              </p>
              <Separator orientation="vertical" className="hidden h-7 sm:block" />
              <div className="flex items-center gap-2">
                <span
                  className="flex h-8 w-8 items-center justify-center border border-ink/15 bg-white font-mono text-[10px] font-medium text-ink"
                  aria-hidden="true"
                >
                  {initials(user.name)}
                </span>
                <div className="hidden sm:block">
                  <p className="max-w-[12rem] truncate text-[12px] font-semibold leading-tight text-ink">
                    {user.name}
                  </p>
                  <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-muted">
                    {ROLE_LABEL[user.role]}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                aria-label="Sign out"
                className="hidden text-ink-muted sm:inline-flex lg:hidden"
              >
                <LogOut />
              </Button>
              <ShieldCheck aria-hidden="true" className="hidden h-4 w-4 text-ink/25 lg:block" />
            </div>
          </div>

          {menuOpen && (
            <div id="mobile-nav" className="border-t border-fog/10 bg-ink px-3 py-4 lg:hidden">
              <div className="mb-3 flex items-center justify-between px-3">
                <p className="eyebrow-light">Navigation</p>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-fog/40">
                  {ROLE_LABEL[user.role]}
                </p>
              </div>
              <NavItem
                role={user.role}
                active={pathname.startsWith(roleHome(user.role))}
                onNavigate={() => setMenuOpen(false)}
              />
              <div className="mt-3 flex items-center justify-between border-t border-fog/10 px-3 pt-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-fog">{user.name}</p>
                  <p className="truncate font-mono text-[9px] uppercase tracking-[0.1em] text-fog/55">
                    {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="flex items-center gap-2 px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-fog/70 hover:text-fog focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-route focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
                >
                  Sign out
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </header>

        <main id="main" className="flex-1 px-4 py-7 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
          <div className="mx-auto w-full max-w-[1240px]">{children}</div>
        </main>

        <footer className="border-t border-ink/10 px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-muted">
              Carry Me courier network · Internal operations
            </p>
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-delivery" />
              Dispatch link active
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
