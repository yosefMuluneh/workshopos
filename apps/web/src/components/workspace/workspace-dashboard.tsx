'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import {
  organizationWorkspaceDashboardResponseSchema,
  type OrganizationWorkspaceDashboardResponse,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

function formatDate(value: string, timezone: string) {
  try {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value)) + ' UTC';
  }
}

function Metric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return <article className="motion-card rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_8px_28px_rgba(24,37,30,.035)]"><p className="text-xs font-medium text-[var(--muted)]">{label}</p><p className="mt-3 text-3xl font-semibold tracking-[-0.06em] tabular-nums">{value.toLocaleString()}</p><p className="mt-2 text-xs text-[var(--muted)]">{detail}</p></article>;
}

export function WorkspaceDashboard({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const [data, setData] = useState<OrganizationWorkspaceDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiFetch('/api/backend/organizations/' + organizationId + '/workspace/dashboard')
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const candidate =
          typeof payload === 'object' && payload !== null && 'dashboard' in payload
            ? payload.dashboard
            : null;
        const parsed = organizationWorkspaceDashboardResponseSchema.safeParse(candidate);
        if (!response.ok || !parsed.success) {
          throw new Error(response.status === 403 ? 'Your role does not allow access to this dashboard.' : 'Dashboard data is temporarily unavailable.');
        }
        if (active) setData(parsed.data);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Dashboard unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [apiFetch, organizationId]);

  if (loading) return <div aria-label="Loading dashboard" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><div className="h-32 animate-pulse rounded-xl bg-[var(--surface-muted)]" /><div className="h-32 animate-pulse rounded-xl bg-[var(--surface-muted)]" /><div className="h-32 animate-pulse rounded-xl bg-[var(--surface-muted)]" /><div className="h-32 animate-pulse rounded-xl bg-[var(--surface-muted)]" /></div>;
  if (error || !data) return <div role="alert" className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-5 text-sm text-[var(--danger)]">{error ?? 'Dashboard data unavailable.'}</div>;

  const { summary, upcomingSessions } = data;
  return (
    <div>
      <header className="motion-enter flex flex-wrap items-end justify-between gap-5"><div><p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]"><span className="size-2 rounded-full bg-[#8aab77]" /> Workspace overview</p><h2 className="mt-3 text-3xl font-semibold tracking-[-0.06em] sm:text-4xl">Make good things happen.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">Your workshops, sessions, and people — all in one place.</p></div><div className="flex flex-wrap gap-2"><Link href={'/workspace/' + organizationId + '/workshops'} className="motion-press inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--primary-strong)]">＋ Create workshop</Link><Link href={'/workspace/' + organizationId + '/sessions'} className="motion-press inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]">Schedule session ↗</Link></div></header>
      <section aria-label="Organization metrics" className="motion-enter motion-delay-1 mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Workshops" value={summary.workshops.total} detail={summary.workshops.PUBLISHED + ' published · ' + summary.workshops.DRAFT + ' drafts'} />
        <Metric label="Upcoming sessions" value={summary.sessions.upcoming} detail={summary.sessions.SCHEDULED + ' scheduled overall'} />
        <Metric label="Confirmed reservations" value={summary.reservations.CONFIRMED} detail={summary.reservations.ATTENDED + ' attended · ' + summary.reservations.NO_SHOW + ' no-shows'} />
        <Metric label="Places remaining" value={summary.capacity.upcomingRemaining} detail={summary.capacity.upcomingReserved + ' reserved of ' + summary.capacity.upcomingTotal} />
      </section>
      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-xl font-semibold tracking-tight">Upcoming sessions</h3><p className="mt-1 text-sm text-[var(--muted)]">The next scheduled sessions across your workshops.</p></div><Link href={'/workspace/' + organizationId + '/sessions'} className="text-xs font-semibold text-[var(--primary)]">All sessions ↗</Link></div>
        {upcomingSessions.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center"><h4 className="font-semibold">Nothing scheduled yet</h4><p className="mt-2 text-sm text-[var(--muted)]">Create a session when your next workshop date is ready.</p><Link href={'/workspace/' + organizationId + '/sessions'} className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white">Manage sessions</Link></div> : <div className="mt-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_8px_28px_rgba(24,37,30,.035)]">{upcomingSessions.map((session) => <article key={session.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><p className="text-sm font-semibold">{session.workshop.title}</p><p className="mt-1 text-xs text-[var(--muted)]">{session.title || 'Workshop session'} · {formatDate(session.startsAt, session.venue?.timezone || 'UTC')}</p>{session.venue?.name ? <p className="mt-1 text-xs text-[var(--muted)]">{session.venue.name}</p> : null}</div><div className="text-right"><p className="text-sm font-semibold tabular-nums">{session.reservedCount} / {session.capacity}</p><p className="mt-1 text-[10px] text-[var(--muted)]">reserved</p></div></article>)}</div>}
      </section>
      <p className="mt-8 text-[11px] text-[var(--muted)]">Data generated {new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.generatedAt))}</p>
    </div>
  );
}
