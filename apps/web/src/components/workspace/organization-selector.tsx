'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { organizationListResponseSchema, type Organization } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { SiteHeader } from '@/components/site-header';

export function OrganizationSelector() {
  const { apiFetch, user, isLoading: authLoading } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    void apiFetch('/api/backend/organizations')
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const parsed = organizationListResponseSchema.safeParse(payload);
        if (!response.ok || !parsed.success) {
          throw new Error(
            response.status === 403
              ? 'You do not have access to an organization workspace.'
              : 'We could not load your organizations. Please try again.',
          );
        }
        if (active) setOrganizations(parsed.data.organizations);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : 'The organization list is unavailable.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, authLoading, user]);

  if (authLoading || loading) {
    return (
      <>
        <SiteHeader />
        <div className="mx-auto max-w-5xl px-5 py-16">
          <div className="h-8 w-56 animate-pulse rounded bg-[var(--surface-muted)]" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="h-36 animate-pulse rounded-2xl bg-[var(--surface)]" />
            <div className="h-36 animate-pulse rounded-2xl bg-[var(--surface)]" />
          </div>
        </div>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-5 py-20 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
            Organization workspace
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight">Sign in to continue.</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">
            Your organization tools are available to active team members.
          </p>
          <Link
            className="mt-7 inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white"
            href="/account"
          >
            Sign in
          </Link>
        </main>
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="motion-enter mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--primary)]">
            Your organizations
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.055em] sm:text-5xl">
            Choose a workspace.
          </h1>
          <p className="mt-4 text-base leading-7 text-[var(--muted)]">
            Switch into the organization you want to manage. Your workspace data stays scoped to
            that organization.
          </p>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href="/workspace/new"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--primary-strong)]"
          >
            Create an organization
          </Link>
          <Link
            href="/#discover"
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            Explore workshops
          </Link>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-8 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-4 text-sm text-[var(--danger)]"
          >
            {error}
          </div>
        ) : null}

        {!error && organizations.length === 0 ? (
          <div className="motion-enter relative isolate mt-10 overflow-hidden rounded-[26px] border border-[var(--border)] bg-[radial-gradient(circle_at_100%_0%,rgba(213,227,162,.24),transparent_32%),var(--surface)] p-7 shadow-[0_18px_48px_rgba(24,37,30,.06)] sm:p-9">
            <h2 className="text-xl font-semibold">Your organization journey starts here</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">
              Create an organization and become its owner, or accept an invitation from an existing
              team. You can explore public workshops while you get set up.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/workspace/new"
                className="inline-flex min-h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white"
              >
                Create your workspace
              </Link>
              <Link
                href="/#discover"
                className="inline-flex min-h-10 items-center text-sm font-semibold text-[var(--primary)]"
              >
                Explore workshops ↗
              </Link>
            </div>
          </div>
        ) : null}

        <div className="mt-9 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {organizations.map((organization) => (
            <Link
              key={organization.id}
              href={'/workspace/' + organization.id}
              className="motion-card group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_8px_28px_rgba(24,37,30,.035)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus)]"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="grid size-11 place-items-center rounded-xl bg-[var(--surface-muted)] text-lg font-semibold text-[var(--primary)]">
                  {organization.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  {organization.role?.replaceAll('_', ' ') ?? 'Member'}
                </span>
              </div>
              <h2 className="mt-6 text-xl font-semibold tracking-tight group-hover:text-[var(--primary)]">
                {organization.name}
              </h2>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {organization.description || 'Organization workspace'}
              </p>
              <div className="mt-7 flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
                <span>{organization.timezone}</span>
                <span className="font-semibold text-[var(--primary)]">Open workspace ↗</span>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
