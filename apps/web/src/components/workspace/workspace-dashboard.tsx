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
    return new Intl.DateTimeFormat('en', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(new Date(value));
  } catch {
    return (
      new Intl.DateTimeFormat('en', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(new Date(value)) + ' UTC'
    );
  }
}

function Metric({
  label,
  value,
  detail,
  index,
}: {
  label: string;
  value: number;
  detail: string;
  index: number;
}) {
  return (
    <article className="motion-card group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_8px_28px_rgba(24,37,30,.035)] transition hover:-translate-y-0.5 hover:border-[var(--primary)]/40 hover:shadow-[0_16px_38px_rgba(24,37,30,.07)] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-[var(--muted)]">{label}</p>
        <span className="grid size-8 place-items-center rounded-full bg-[var(--surface-muted)] text-[11px] font-semibold text-[var(--primary)]">
          0{index + 1}
        </span>
      </div>
      <p className="mt-5 text-4xl font-semibold tracking-[-0.075em] tabular-nums">
        {value.toLocaleString()}
      </p>
      <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{detail}</p>
    </article>
  );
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
        if (!response.ok || !parsed.success)
          throw new Error(
            response.status === 403
              ? 'Your role does not allow access to this dashboard.'
              : 'Dashboard data is temporarily unavailable.',
          );
        if (active) setData(parsed.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Dashboard unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, organizationId]);

  if (loading)
    return (
      <div aria-label="Loading dashboard" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]"
          />
        ))}
      </div>
    );
  if (error || !data)
    return (
      <div
        role="alert"
        className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-5 text-sm text-[var(--danger)]"
      >
        {error ?? 'Dashboard data unavailable.'}
      </div>
    );

  const { summary, upcomingSessions } = data;
  const actions = [
    {
      href: '/workspace/' + organizationId + '/workshops',
      label: 'Create workshop',
      detail: 'Shape your next learning experience',
      symbol: '+',
    },
    {
      href: '/workspace/' + organizationId + '/sessions',
      label: 'Schedule a session',
      detail: 'Set a date, venue, and capacity',
      symbol: '↗',
    },
    {
      href: '/workspace/' + organizationId + '/reservations',
      label: 'View participants',
      detail: 'Keep up with your attendees',
      symbol: '→',
    },
  ];

  return (
    <div className="space-y-10">
      <header className="motion-enter relative overflow-hidden rounded-[26px] bg-[var(--primary-strong)] px-6 py-8 text-white shadow-[0_20px_55px_rgba(24,37,30,.12)] sm:px-9 sm:py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-28 size-72 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 -top-12 size-48 rounded-full border border-white/10"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-7">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
              <span className="size-1.5 rounded-full bg-[#d5e3a2]" /> Your workspace
            </p>
            <h2 className="mt-4 text-4xl font-medium leading-[1.02] tracking-[-0.07em] sm:text-5xl">
              Make good things <em className="font-serif font-normal text-[#d5e3a2]">happen.</em>
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-white/70">
              A clear view of your workshops, upcoming sessions, and the people learning with you.
            </p>
          </div>
          <Link
            href={'/workspace/' + organizationId + '/workshops'}
            className="motion-press inline-flex min-h-11 items-center gap-3 rounded-full bg-[#d5e3a2] px-5 text-xs font-bold text-[#233b2e] transition hover:bg-white"
          >
            Create a workshop <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>

      <section
        aria-label="Organization metrics"
        className="motion-enter motion-delay-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Metric
          index={0}
          label="Workshops"
          value={summary.workshops.total}
          detail={
            summary.workshops.PUBLISHED + ' published · ' + summary.workshops.DRAFT + ' drafts'
          }
        />
        <Metric
          index={1}
          label="Upcoming sessions"
          value={summary.sessions.upcoming}
          detail={summary.sessions.SCHEDULED + ' scheduled overall'}
        />
        <Metric
          index={2}
          label="Confirmed reservations"
          value={summary.reservations.CONFIRMED}
          detail={
            summary.reservations.ATTENDED +
            ' attended · ' +
            summary.reservations.NO_SHOW +
            ' no-shows'
          }
        />
        <Metric
          index={3}
          label="Places remaining"
          value={summary.capacity.upcomingRemaining}
          detail={
            summary.capacity.upcomingReserved + ' reserved of ' + summary.capacity.upcomingTotal
          }
        />
      </section>

      <section className="motion-enter motion-delay-2">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
              Keep things moving
            </p>
            <h3 className="mt-2 text-2xl font-semibold tracking-[-0.06em]">Quick actions</h3>
          </div>
          <span className="text-xs text-[var(--muted)]">Your everyday tools</span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {actions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_12px_30px_rgba(24,37,30,.06)]"
            >
              <span className="grid size-9 place-items-center rounded-full bg-[var(--surface-muted)] text-lg text-[var(--primary)] transition group-hover:bg-[var(--primary)] group-hover:text-white">
                {action.symbol}
              </span>
              <h4 className="mt-5 text-sm font-semibold">
                {action.label} <span className="text-[var(--primary)]">↗</span>
              </h4>
              <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{action.detail}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="motion-enter motion-delay-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
              What’s next
            </p>
            <h3 className="mt-2 text-2xl font-semibold tracking-[-0.06em]">Upcoming sessions</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">
              The next scheduled sessions across your workshops.
            </p>
          </div>
          <Link
            href={'/workspace/' + organizationId + '/sessions'}
            className="text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            All sessions ↗
          </Link>
        </div>
        {upcomingSessions.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-14 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-[var(--surface-muted)] font-serif text-2xl italic text-[var(--primary)]">
              w
            </span>
            <h4 className="mt-4 font-semibold">Nothing scheduled yet</h4>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Create a session when your next workshop date is ready.
            </p>
            <Link
              href={'/workspace/' + organizationId + '/sessions'}
              className="mt-5 inline-flex min-h-10 items-center rounded-full bg-[var(--primary)] px-5 text-xs font-semibold text-white transition hover:bg-[var(--primary-strong)]"
            >
              Manage sessions ↗
            </Link>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_8px_28px_rgba(24,37,30,.035)]">
            {upcomingSessions.map((session) => (
              <article
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 transition hover:bg-[var(--surface-muted)] sm:px-6"
              >
                <div className="flex min-w-0 items-start gap-4">
                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--surface-muted)] text-sm text-[var(--primary)]">
                    ◷
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{session.workshop.title}</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {session.title || 'Workshop session'} ·{' '}
                      {formatDate(session.startsAt, session.venue?.timezone || 'UTC')}
                    </p>
                    {session.venue?.name ? (
                      <p className="mt-1 text-xs text-[var(--muted)]">{session.venue.name}</p>
                    ) : null}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-muted)] px-4 py-2 text-right">
                  <p className="text-sm font-semibold tabular-nums">
                    {session.reservedCount} / {session.capacity}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[var(--muted)]">reserved</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <p className="border-t border-[var(--border)] pt-5 text-[11px] text-[var(--muted)]">
        Data generated{' '}
        {new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(data.generatedAt),
        )}
      </p>
    </div>
  );
}
