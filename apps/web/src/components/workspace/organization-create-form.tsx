'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { createOrganizationRequestSchema, organizationSchema } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { TimezoneSelect } from '@/components/ui/timezone-select';

const fieldClass =
  'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10';

export function OrganizationCreateForm() {
  const { apiFetch, user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [timezone, setTimezone] = useState('Africa/Addis_Ababa');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = createOrganizationRequestSchema.safeParse({
      name,
      ...(slug.trim() ? { slug: slug.trim() } : {}),
      description: description.trim() || null,
      timezone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the organization details.');
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch('/api/backend/organizations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const payload: unknown = await response.json().catch(() => null);
      const candidate =
        typeof payload === 'object' && payload !== null && 'organization' in payload
          ? payload.organization
          : null;
      const result = organizationSchema.safeParse(candidate);
      if (!response.ok || !result.success) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'We could not create the workspace. Please check the details and try again.';
        throw new Error(message);
      }
      router.replace('/workspace/' + result.data.id);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workspace creation failed.');
    } finally {
      setSaving(false);
    }
  }

  if (authLoading) {
    return (
      <main className="mx-auto max-w-5xl px-5 py-16">
        <div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
        <div className="mt-8 h-96 animate-pulse rounded-2xl bg-[var(--surface)]" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in to create a workspace.</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">
          Create an account or sign in before setting up your organization.
        </p>
        <Link
          href="/account?next=%2Fworkspace%2Fnew"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white"
        >
          Sign in or create account
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 lg:py-14">
      <Link
        href="/workspace"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary)] transition hover:gap-3"
      >
        ← All workspaces
      </Link>
      <div className="motion-enter mt-7 grid items-stretch gap-5 lg:grid-cols-[.82fr_1.18fr]">
        <section className="relative isolate flex min-h-[430px] flex-col justify-between overflow-hidden rounded-[28px] bg-[radial-gradient(circle_at_100%_0%,rgba(213,227,162,.22),transparent_32%),linear-gradient(145deg,#173f2c,#24583f)] p-7 text-white shadow-[0_24px_65px_rgba(23,63,44,.16)] sm:p-9">
          <span className="motion-orbit pointer-events-none absolute -right-20 top-16 size-72 rounded-full border border-white/10" />
          <span className="pointer-events-none absolute -bottom-28 -left-20 size-80 rounded-full border border-white/10" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[.16em] text-[#d5e3a2]">
              <span className="size-1.5 rounded-full bg-[#d5e3a2]" /> Organizer setup
            </span>
            <h1 className="mt-9 text-balance text-4xl font-semibold leading-[1.02] tracking-[-.07em] sm:text-5xl">
              Give your ideas a place to{' '}
              <em className="font-serif font-normal text-[#d5e3a2]">happen.</em>
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-7 text-white/70">
              Your workspace is the home for your workshops, sessions, reservations, venues, and
              team.
            </p>
          </div>
          <ol className="relative mt-12 grid gap-4 border-t border-white/15 pt-6">
            <li className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-full bg-[#d5e3a2] text-xs font-bold text-[#173f2c]">
                1
              </span>
              <span className="text-xs font-medium text-white/90">Create your organization</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-full border border-white/20 text-xs font-bold text-[#d5e3a2]">
                2
              </span>
              <span className="text-xs font-medium text-white/75">
                Build your workshop catalogue
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-full border border-white/20 text-xs font-bold text-[#d5e3a2]">
                3
              </span>
              <span className="text-xs font-medium text-white/75">
                Schedule sessions and welcome guests
              </span>
            </li>
          </ol>
        </section>
        <section className="rounded-[28px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_16px_48px_rgba(24,37,30,.055)] sm:p-9">
          <div className="max-w-xl">
            <p className="text-[10px] font-bold uppercase tracking-[.17em] text-[var(--primary)]">
              The first step
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-.06em] sm:text-4xl">
              Create your workspace.
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
              You’ll become the organization owner and can invite your team once setup is complete.
            </p>
          </div>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Organization name
              <input
                className={fieldClass}
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={160}
                placeholder="e.g. Sample Studio"
                required
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Workspace address <span className="font-normal text-[var(--muted)]">(optional)</span>
              <div className="mt-2 flex min-h-11 items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] transition focus-within:border-[var(--primary)] focus-within:ring-4 focus-within:ring-[var(--primary)]/10">
                <span className="pl-3.5 text-xs text-[var(--muted)]">/workshops/</span>
                <input
                  className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-sm text-[var(--ink)] outline-none"
                  value={slug}
                  onChange={(event) =>
                    setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
                  }
                  minLength={2}
                  maxLength={80}
                  placeholder="sample-studio"
                />
              </div>
              <span className="mt-2 block text-[10px] font-normal leading-5 text-[var(--muted)]">
                Leave blank to generate a unique address from your organization name.
              </span>
            </label>
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Description <span className="font-normal text-[var(--muted)]">(optional)</span>
              <textarea
                className={fieldClass + ' min-h-28 py-3'}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={5000}
                placeholder="What kind of workshops does your organization offer?"
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Default timezone
              <TimezoneSelect
                value={timezone}
                onChange={setTimezone}
                ariaLabel="Default timezone"
              />
              <span className="mt-2 block text-[10px] font-normal leading-5 text-[var(--muted)]">
                Session dates and times will use this timezone.
              </span>
            </label>
            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-[var(--danger-surface)] p-3 text-xs leading-5 text-[var(--danger)]"
              >
                {error}
              </p>
            ) : null}
            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xs text-[10px] leading-5 text-[var(--muted)]">
                You can create multiple workshops and sessions inside this workspace.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="motion-press motion-sheen inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--primary)] px-6 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--primary-strong)] disabled:cursor-wait disabled:opacity-60"
              >
                {saving ? 'Creating workspace…' : 'Create workspace'}{' '}
                <span className="ml-2" aria-hidden="true">
                  ↗
                </span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
