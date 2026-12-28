'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { organizationSchema, type Organization } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

type Props = { organizationId: string; children: ReactNode };
type NavigationItem = { label: string; href: string; roles: string[] };

export const WorkspaceRoleContext = createContext<string>('STAFF');

const items: NavigationItem[] = [
  { label: 'Overview', href: '', roles: ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER', 'STAFF'] },
  { label: 'Workshops', href: '/workshops', roles: ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER'] },
  { label: 'Sessions', href: '/sessions', roles: ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER', 'STAFF'] },
  { label: 'Reservations', href: '/reservations', roles: ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER', 'STAFF'] },
  { label: 'Venues', href: '/venues', roles: ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER'] },
  { label: 'Team', href: '/team', roles: ['OWNER', 'ADMIN'] },
  { label: 'Settings', href: '/settings', roles: ['OWNER', 'ADMIN'] },
];

export function WorkspaceShell({ organizationId, children }: Props) {
  const { apiFetch, user, signOut, isLoading: authLoading } = useAuth();
  const pathname = usePathname();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavButtonRef = useRef<HTMLButtonElement>(null);
  const base = '/workspace/' + organizationId;

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    void apiFetch('/api/backend/organizations/' + organizationId)
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const candidate = typeof payload === 'object' && payload !== null && 'organization' in payload
          ? payload.organization
          : null;
        const parsed = organizationSchema.safeParse(candidate);
        if (!response.ok || !parsed.success) {
          throw new Error(response.status === 403 ? 'You do not have permission to access this workspace.' : 'This organization workspace could not be loaded.');
        }
        if (active) setOrganization(parsed.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Workspace unavailable.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [apiFetch, authLoading, organizationId, user]);

  if (authLoading || loading) return <div className="mx-auto max-w-7xl px-5 py-12"><div className="h-7 w-64 animate-pulse rounded bg-[var(--surface-muted)]" /><div className="mt-8 h-96 animate-pulse rounded-2xl bg-[var(--surface)]" /></div>;
  if (!user) return <main className="mx-auto max-w-3xl px-5 py-20 text-center"><h1 className="text-3xl font-semibold">Sign in to access your workspace.</h1><Link className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white" href="/account">Sign in</Link></main>;
  if (error || !organization) return <main className="mx-auto max-w-3xl px-5 py-20"><div role="alert" className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-6 text-sm text-[var(--danger)]">{error ?? 'Organization not found.'}</div><Link href="/workspace" className="mt-5 inline-flex text-sm font-semibold text-[var(--primary)]">← Choose another workspace</Link></main>;

  const visibleItems = items.filter((item) => item.roles.includes(organization.role ?? 'STAFF'));
  const routeAllowed = visibleItems.some((item) => {
    const href = base + item.href;
    return item.href === '' ? pathname === base : pathname === href || pathname.startsWith(href + '/');
  });
  return (
    <div className="min-h-[calc(100vh-72px)] bg-[var(--canvas)]">
      <div className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="min-w-0"><Link href="/workspace" className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--primary)]">All workspaces</Link><div className="mt-1 flex flex-wrap items-center gap-3"><h1 className="truncate text-lg font-semibold tracking-tight">{organization.name}</h1><span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{organization.role?.replaceAll('_', ' ')}</span></div></div>
          <div className="flex items-center gap-4"><Link href="/" className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--primary)]">Public site ↗</Link><button type="button" onClick={() => void signOut()} className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--danger)]">Sign out</button></div>
        </div>
      </div>
      <div className="mx-auto grid max-w-[1480px] gap-0 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="border-b border-[var(--border)] bg-[var(--surface)] p-3 lg:min-h-[calc(100vh-145px)] lg:border-b-0 lg:border-r lg:p-5">
          <div className="mb-2 flex items-center justify-between gap-3 lg:hidden">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">Workspace navigation</span>
            <button ref={mobileNavButtonRef} type="button" aria-label={mobileNavOpen ? 'Close workspace navigation' : 'Open workspace navigation'} aria-expanded={mobileNavOpen} aria-controls="workspace-navigation" onClick={() => setMobileNavOpen((open) => !open)} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--ink)]">
              {mobileNavOpen ? 'Close menu' : 'Open menu'}
            </button>
          </div>
          <nav id="workspace-navigation" aria-label="Organization workspace" onKeyDown={(event) => { if (event.key === 'Escape') { setMobileNavOpen(false); mobileNavButtonRef.current?.focus(); } }} className={(mobileNavOpen ? 'flex' : 'hidden') + ' flex-col gap-1 lg:flex'}>
            {visibleItems.map((item) => {
              const href = base + item.href;
              const active = item.href === '' ? pathname === base : pathname.startsWith(href);
              return <Link key={item.label} href={href} aria-current={active ? 'page' : undefined} className={'shrink-0 rounded-lg px-3 py-2.5 text-sm font-medium transition ' + (active ? 'bg-[var(--nav-active)] text-[var(--primary)]' : 'text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]')}>{item.label}</Link>;
            })}
          </nav>
        </aside>
        <WorkspaceRoleContext.Provider value={organization.role ?? 'STAFF'}>
          <main className="min-w-0 px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
            {routeAllowed ? children : (
              <section className="mx-auto max-w-2xl rounded-2xl border border-[var(--danger-border)] bg-[var(--surface)] p-7" aria-labelledby="workspace-forbidden-title">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--danger)]">Restricted workspace area</p>
                <h2 id="workspace-forbidden-title" className="mt-3 text-2xl font-semibold tracking-tight">Your role does not include this section.</h2>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Ask an organization owner or administrator if you need access.</p>
                <Link href={base} className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white">Back to overview</Link>
              </section>
            )}
          </main>
        </WorkspaceRoleContext.Provider>
      </div>
    </div>
  );
}
