'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
  createOrganizationRequestSchema,
  organizationSchema,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

const fieldClass = 'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10';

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
      const candidate = typeof payload === 'object' && payload !== null && 'organization' in payload
        ? payload.organization
        : null;
      const result = organizationSchema.safeParse(candidate);
      if (!response.ok || !result.success) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload &&
          typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error &&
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
    return <main className="mx-auto max-w-5xl px-5 py-16"><div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-muted)]" /><div className="mt-8 h-96 animate-pulse rounded-2xl bg-[var(--surface)]" /></main>;
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in to create a workspace.</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">Create an account or sign in before setting up your organization.</p>
        <Link href="/account?next=%2Fworkspace%2Fnew" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white">Sign in or create account</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8 lg:py-16">
      <Link href="/workspace" className="text-sm font-semibold text-[var(--primary)] hover:underline">← All workspaces</Link>
      <div className="mt-8 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--primary)]">Get started</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.055em] sm:text-5xl">Create your workspace.</h1>
        <p className="mt-4 text-base leading-7 text-[var(--muted)]">Set up your organization to publish workshops, schedule sessions, manage reservations, and invite your team. You’ll become its owner.</p>
      </div>
      <form onSubmit={submit} className="mt-9 max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <label className="block text-sm font-semibold">Organization name
          <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={160} placeholder="e.g. Sample Studio" required />
        </label>
        <label className="mt-5 block text-sm font-semibold">Workspace address <span className="font-normal text-[var(--muted)]">(optional)</span>
          <div className="mt-2 flex min-h-11 items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] focus-within:border-[var(--primary)]">
            <span className="pl-3.5 text-sm text-[var(--muted)]">/workshops/</span>
            <input className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-sm text-[var(--ink)] outline-none" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} minLength={2} maxLength={80} placeholder="sample-studio" />
          </div>
          <span className="mt-2 block text-xs font-normal text-[var(--muted)]">Leave blank to generate an address from your organization name. It must be unique.</span>
        </label>
        <label className="mt-5 block text-sm font-semibold">Description <span className="font-normal text-[var(--muted)]">(optional)</span>
          <textarea className={fieldClass + ' min-h-28 py-3'} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} placeholder="What kind of workshops does your organization offer?" />
        </label>
        <label className="mt-5 block text-sm font-semibold">Default timezone
          <input className={fieldClass} value={timezone} onChange={(event) => setTimezone(event.target.value)} maxLength={64} required />
          <span className="mt-2 block text-xs font-normal text-[var(--muted)]">Use an IANA timezone, such as Africa/Addis_Ababa or Europe/London.</span>
        </label>
        {error ? <p role="alert" className="mt-5 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]">{error}</p> : null}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
          <p className="max-w-xs text-xs leading-5 text-[var(--muted)]">Creating a workspace makes you its owner. You can invite staff and managers after setup.</p>
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--primary-strong)] disabled:cursor-wait disabled:opacity-60">{saving ? 'Creating…' : 'Create workspace'}</button>
        </div>
      </form>
    </main>
  );
}
