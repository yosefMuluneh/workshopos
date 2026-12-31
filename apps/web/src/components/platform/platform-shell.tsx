'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { platformAdminMetricsResponseSchema } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

export function PlatformShell({ children }: { children: ReactNode }) {
  const { apiFetch, user, signOut, isLoading } = useAuth();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      setChecking(false);
      return;
    }
    let active = true;
    void apiFetch('/api/backend/platform/metrics')
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const parsed = platformAdminMetricsResponseSchema.safeParse(payload);
        if (!response.ok || !parsed.success)
          throw new Error(
            response.status === 403
              ? 'An active platform administrator grant is required.'
              : 'Platform administration is unavailable.',
          );
        if (active) setAuthorized(true);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Access denied.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, isLoading, user]);

  if (isLoading || checking)
    return (
      <div className="mx-auto max-w-6xl px-5 py-16">
        <div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
        <div className="mt-8 h-80 animate-pulse rounded-xl bg-[var(--surface)]" />
      </div>
    );
  if (!user)
    return (
      <main className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="text-3xl font-semibold">Sign in to continue.</h1>
        <Link
          href="/account"
          className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white"
        >
          Sign in
        </Link>
      </main>
    );
  if (!authorized)
    return (
      <main className="mx-auto max-w-3xl px-5 py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--danger)]">
          Restricted area
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Platform access required.</h1>
        <p role="alert" className="mt-3 text-sm text-[var(--muted)]">
          {error ?? 'You are not authorized to access platform administration.'}
        </p>
        <Link href="/" className="mt-6 inline-flex text-sm font-semibold text-[var(--primary)]">
          Return to public site ↗
        </Link>
      </main>
    );

  const links = [
    { label: 'Overview', href: '/platform' },
    { label: 'Organizations', href: '/platform/organizations' },
    { label: 'Users', href: '/platform/users' },
  ];
  return (
    <div className="min-h-[calc(100vh-72px)] bg-[var(--canvas)]">
      <div className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--danger)]">
              Platform control plane
            </p>
            <h1 className="mt-1 text-lg font-semibold">WorkshopOS administration</h1>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--primary)]"
            >
              Public site ↗
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--danger)]"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-[1480px] px-5 py-4 sm:px-8">
        <nav aria-label="Platform administration" className="flex flex-wrap gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={
                'rounded-lg px-4 py-2.5 text-xs font-semibold transition ' +
                (pathname === link.href
                  ? 'bg-[var(--nav-active)] text-[var(--primary)]'
                  : 'text-[var(--muted)] hover:bg-[var(--surface-muted)]')
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
      <main className="mx-auto max-w-[1480px] px-5 pb-14 pt-6 sm:px-8">{children}</main>
    </div>
  );
}
