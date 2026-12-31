'use client';

import { useEffect, useState, type FormEvent } from 'react';

import {
  organizationSchema,
  updateOrganizationRequestSchema,
  type Organization,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { TimezoneSelect } from '@/components/ui/timezone-select';

export function OrganizationSettings({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiFetch('/api/backend/organizations/' + organizationId)
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const value =
          typeof payload === 'object' && payload !== null && 'organization' in payload
            ? payload.organization
            : null;
        const parsed = organizationSchema.safeParse(value);
        if (!response.ok || !parsed.success)
          throw new Error('Organization settings could not be loaded.');
        if (active) {
          setOrganization(parsed.data);
          setName(parsed.data.name);
          setDescription(parsed.data.description ?? '');
          setTimezone(parsed.data.timezone);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Settings unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, organizationId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = updateOrganizationRequestSchema.safeParse({
      name,
      description: description || null,
      timezone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the information and try again.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const payload: unknown = await response.json().catch(() => null);
      const value =
        typeof payload === 'object' && payload !== null && 'organization' in payload
          ? payload.organization
          : null;
      const result = organizationSchema.safeParse(value);
      if (!response.ok || !result.success)
        throw new Error('Changes could not be saved. Check your permissions and try again.');
      setOrganization(result.data);
      setNotice('Organization settings saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Changes could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="h-72 animate-pulse rounded-xl bg-[var(--surface-muted)]" />;
  if (error && !organization)
    return (
      <div
        role="alert"
        className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-5 text-sm text-[var(--danger)]"
      >
        {error}
      </div>
    );
  if (!organization) return null;

  const field =
    'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10';
  return (
    <section className="motion-enter max-w-4xl">
      <header className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--primary)]">
          Workspace configuration
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.065em] sm:text-4xl">
          Organization <em className="font-serif font-normal text-[var(--primary)]">settings.</em>
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
          Manage the public identity and default timezone used across your organization’s workshops
          and sessions.
        </p>
        <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold text-[var(--muted)]">
          <span className="size-1.5 rounded-full bg-[var(--success)]" /> Organization workspace
        </div>
      </header>
      <form
        onSubmit={submit}
        className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_12px_36px_rgba(24,37,30,.04)] sm:p-8"
      >
        <div className="mb-6 border-b border-[var(--border)] pb-5">
          <h3 className="text-base font-semibold tracking-tight">Public profile</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">
            These details help people recognize your organization.
          </p>
        </div>
        \n{' '}
        <label className="block text-xs font-semibold">
          Organization name
          <input
            className={field}
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={2}
            maxLength={160}
            required
          />
        </label>
        <label className="mt-5 block text-xs font-semibold">
          Description
          <textarea
            className={field + ' min-h-32 py-3'}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={5000}
          />
        </label>
        <div className="mt-7 border-t border-[var(--border)] pt-6">
          <h3 className="text-base font-semibold tracking-tight">Regional preferences</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Set the timezone used when displaying session dates and times.
          </p>
        </div>
        \n{' '}
        <label className="mt-5 block text-xs font-semibold">
          Timezone
          <TimezoneSelect value={timezone} onChange={setTimezone} />
          <span className="mt-2 block text-[11px] font-normal text-[var(--muted)]">
            Choose the timezone used for session scheduling and display.
          </span>
        </label>
        {error ? (
          <p role="alert" className="mt-5 text-sm text-[var(--danger)]">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-5 text-sm text-[var(--success)]">
            {notice}
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
          <span className="text-xs text-[var(--muted)]">
            Organization slug:{' '}
            <strong className="font-semibold text-[var(--ink)]">{organization.slug}</strong>
          </span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--primary-strong)] disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  );
}
