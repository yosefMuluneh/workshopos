'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import {
  platformAdminMetricsResponseSchema,
  type PlatformAdminMetricsResponse,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

export function PlatformOverview() {
  const { apiFetch } = useAuth();
  const [metrics, setMetrics] = useState<PlatformAdminMetricsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void apiFetch('/api/backend/platform/metrics')
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const parsed = platformAdminMetricsResponseSchema.safeParse(payload);
        if (!response.ok || !parsed.success)
          throw new Error('Platform metrics could not be loaded.');
        if (active) setMetrics(parsed.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Metrics unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch]);

  if (loading)
    return (
      <div
        aria-label="Loading platform metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]"
          />
        ))}
      </div>
    );
  if (error || !metrics)
    return (
      <div
        role="alert"
        className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-5 text-sm text-[var(--danger)]"
      >
        {error ?? 'Metrics unavailable.'}
      </div>
    );

  const cards = [
    {
      label: 'Organizations',
      value: metrics.organizations.total,
      detail:
        metrics.organizations.active +
        ' active · ' +
        metrics.organizations.suspended +
        ' suspended',
      symbol: '◎',
    },
    {
      label: 'Users',
      value: metrics.users.total,
      detail: metrics.users.active + ' active · ' + metrics.users.suspended + ' suspended',
      symbol: '◉',
    },
    {
      label: 'Workshops',
      value: metrics.workshops,
      detail: 'Across all organizations',
      symbol: '◇',
    },
    {
      label: 'Reservations',
      value: metrics.reservations,
      detail: metrics.platformAdmins + ' active platform admins',
      symbol: '↗',
    },
  ];

  return (
    <section className="space-y-9">
      <header className="relative overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full border border-[var(--border)]"
        />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--danger)]">
            <span className="size-1.5 rounded-full bg-[var(--danger)]" /> Platform control
          </p>
          <h2 className="mt-4 text-4xl font-semibold tracking-[-0.07em] sm:text-5xl">
            System at a <em className="font-serif font-normal text-[var(--primary)]">glance.</em>
          </h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            A live operational overview across every organization, account, workshop, and
            reservation on WorkshopOS.
          </p>
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => (
          <article
            key={card.label}
            className="motion-card rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(24,37,30,.06)]"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--muted)]">{card.label}</p>
              <span className="grid size-9 place-items-center rounded-full bg-[var(--surface-muted)] text-sm text-[var(--primary)]">
                {card.symbol}
              </span>
            </div>
            <p className="mt-5 text-4xl font-semibold tracking-[-0.075em] tabular-nums">
              {card.value.toLocaleString()}
            </p>
            <p className="mt-2 text-xs text-[var(--muted)]">{card.detail}</p>
            <div className="mt-5 h-0.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className="h-full w-full origin-left animate-[loading-pulse_2.4s_ease-in-out_infinite] rounded-full bg-[var(--primary)]"
                style={{ animationDelay: index * 180 + 'ms' }}
              />
            </div>
          </article>
        ))}
      </div>
      <div>
        <div className="mb-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
            Administration
          </p>
          <h3 className="mt-2 text-2xl font-semibold tracking-[-0.06em]">Manage the platform</h3>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Link
            href="/platform/organizations"
            className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 transition hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_14px_32px_rgba(24,37,30,.06)]"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-[var(--surface-muted)] text-lg text-[var(--primary)]">
              ◎
            </span>
            <h3 className="mt-5 text-base font-semibold">
              Organization directory{' '}
              <span className="text-[var(--primary)] transition group-hover:translate-x-1">↗</span>
            </h3>
            <p className="mt-2 max-w-sm text-xs leading-6 text-[var(--muted)]">
              Review organization status and operational footprint across the platform.
            </p>
          </Link>
          <Link
            href="/platform/users"
            className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 transition hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_14px_32px_rgba(24,37,30,.06)]"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-[var(--surface-muted)] text-lg text-[var(--primary)]">
              ◉
            </span>
            <h3 className="mt-5 text-base font-semibold">
              User directory <span className="text-[var(--primary)]">↗</span>
            </h3>
            <p className="mt-2 max-w-sm text-xs leading-6 text-[var(--muted)]">
              Review platform accounts, status, and organization memberships.
            </p>
          </Link>
        </div>
      </div>
    </section>
  );
}
