'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { platformAdminMetricsResponseSchema, type PlatformAdminMetricsResponse } from '@workshopos/contracts';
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
        if (!response.ok || !parsed.success) throw new Error('Platform metrics could not be loaded.');
        if (active) setMetrics(parsed.data);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Metrics unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [apiFetch]);

  if (loading) return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0,1,2,3].map((i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-[var(--surface-muted)]" />)}</div>;
  if (error || !metrics) return <div role="alert" className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-5 text-sm text-[var(--danger)]">{error ?? 'Metrics unavailable.'}</div>;

  const cards = [
    { label: 'Organizations', value: metrics.organizations.total, detail: metrics.organizations.active + ' active · ' + metrics.organizations.suspended + ' suspended' },
    { label: 'Users', value: metrics.users.total, detail: metrics.users.active + ' active · ' + metrics.users.suspended + ' suspended' },
    { label: 'Workshops', value: metrics.workshops, detail: 'Across all organizations' },
    { label: 'Reservations', value: metrics.reservations, detail: metrics.platformAdmins + ' active platform admins' },
  ];
  return <section><header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--danger)]">Platform overview</p><h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">System at a glance.</h2><p className="mt-2 text-sm text-[var(--muted)]">Live platform-wide totals from the administration API.</p></header><div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => <article key={card.label} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs font-medium text-[var(--muted)]">{card.label}</p><p className="mt-3 text-3xl font-semibold tracking-[-0.06em] tabular-nums">{card.value.toLocaleString()}</p><p className="mt-2 text-xs text-[var(--muted)]">{card.detail}</p></article>)}</div><div className="mt-8 grid gap-3 sm:grid-cols-2"><Link href="/platform/organizations" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-[var(--primary)]"><h3 className="font-semibold">Organization directory ↗</h3><p className="mt-2 text-sm text-[var(--muted)]">Review organization status and operational footprint.</p></Link><Link href="/platform/users" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-[var(--primary)]"><h3 className="font-semibold">User directory ↗</h3><p className="mt-2 text-sm text-[var(--muted)]">Review platform accounts and membership totals.</p></Link></div></section>;
}
