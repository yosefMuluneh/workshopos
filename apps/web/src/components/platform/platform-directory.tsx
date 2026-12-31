'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import {
  platformAdminOrganizationListResponseSchema,
  platformAdminUserListResponseSchema,
  platformAdminReasonRequestSchema,
  type PlatformAdminOrganization,
  type PlatformAdminUser,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

type Kind = 'organizations' | 'users';
type Target = { id: string; name: string; status: string };

export function PlatformDirectory({ kind }: { kind: Kind }) {
  const { apiFetch } = useAuth();
  const [organizations, setOrganizations] = useState<PlatformAdminOrganization[]>([]);
  const [users, setUsers] = useState<PlatformAdminUser[]>([]);
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (submittedQuery) params.set('q', submittedQuery);
      const response = await apiFetch('/api/backend/platform/' + kind + '?' + params.toString());
      const payload: unknown = await response.json().catch(() => null);
      if (kind === 'organizations') {
        const parsed = platformAdminOrganizationListResponseSchema.safeParse(payload);
        if (!response.ok || !parsed.success)
          throw new Error('The organization directory could not be loaded.');
        setOrganizations(parsed.data.organizations);
        setTotalPages(parsed.data.pagination.totalPages);
      } else {
        const parsed = platformAdminUserListResponseSchema.safeParse(payload);
        if (!response.ok || !parsed.success)
          throw new Error('The user directory could not be loaded.');
        setUsers(parsed.data.users);
        setTotalPages(parsed.data.pagination.totalPages);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The directory is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, kind, page, submittedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  }

  async function changeStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target) return;
    const parsed = platformAdminReasonRequestSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Provide a reason for this change.');
      return;
    }
    setSaving(true);
    setError(null);
    const action = target.status === 'ACTIVE' ? 'suspend' : 'activate';
    try {
      const response = await apiFetch(
        '/api/backend/platform/' + kind + '/' + target.id + '/' + action,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'The status could not be changed.';
        throw new Error(message);
      }
      setNotice(target.name + ' was ' + (action === 'suspend' ? 'suspended.' : 'activated.'));
      setTarget(null);
      setReason('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The status could not be changed.');
    } finally {
      setSaving(false);
    }
  }

  const title = kind === 'organizations' ? 'Organizations' : 'Users';
  const rows = kind === 'organizations' ? organizations : users;
  return (
    <section>
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--danger)]">
          Platform directory
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">{title}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Search platform records and review account lifecycle state.
        </p>
      </header>
      <form onSubmit={search} className="mt-7 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="platform-search">
          Search {title.toLowerCase()}
        </label>
        <input
          id="platform-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={kind === 'organizations' ? 'Search name or slug' : 'Search name or email'}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)] sm:max-w-md"
        />
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)]"
        >
          Search
        </button>
      </form>
      {notice ? (
        <p role="status" className="mt-4 text-sm text-[var(--success)]">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-6 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        {loading ? (
          <div className="space-y-3 p-5">
            <div className="h-12 animate-pulse rounded bg-[var(--surface-muted)]" />
            <div className="h-12 animate-pulse rounded bg-[var(--surface-muted)]" />
            <div className="h-12 animate-pulse rounded bg-[var(--surface-muted)]" />
          </div>
        ) : rows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h3 className="font-semibold">No matching {title.toLowerCase()}</h3>
            <p className="mt-2 text-sm text-[var(--muted)]">Try a different search term.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[10px] uppercase tracking-[0.12em] text-[var(--muted)]">
                <tr>
                  <th className="px-5 py-3 font-semibold">
                    {kind === 'organizations' ? 'Organization' : 'User'}
                  </th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">
                    {kind === 'organizations'
                      ? 'Members / workshops / venues'
                      : 'Memberships / reservations'}
                  </th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {kind === 'organizations'
                  ? organizations.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-4">
                          <p className="font-semibold">{item.name}</p>
                          <p className="mt-1 text-xs text-[var(--muted)]">/{item.slug}</p>
                        </td>
                        <td className="px-5 py-4">
                          <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-semibold uppercase">
                            {item.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs tabular-nums text-[var(--muted)]">
                          {item.membershipsCount} / {item.workshopsCount} / {item.venuesCount}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setTarget({ id: item.id, name: item.name, status: item.status })
                            }
                            disabled={item.status === 'ARCHIVED'}
                            className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--surface-muted)] disabled:opacity-40"
                          >
                            {item.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))
                  : users.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-4">
                          <p className="font-semibold">{item.displayName}</p>
                          <p className="mt-1 text-xs text-[var(--muted)]">{item.email}</p>
                        </td>
                        <td className="px-5 py-4">
                          <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-semibold uppercase">
                            {item.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs tabular-nums text-[var(--muted)]">
                          {item.membershipsCount} / {item.reservationsCount}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setTarget({
                                id: item.id,
                                name: item.displayName,
                                status: item.status,
                              })
                            }
                            className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--surface-muted)]"
                          >
                            {item.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-[var(--muted)]">
          Page {page}
          {totalPages > 0 ? ' of ' + totalPages : ''}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => value - 1)}
            className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((value) => value + 1)}
            className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
      {target ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="status-dialog-title"
            onSubmit={changeStatus}
            className="w-full max-w-md rounded-xl bg-[var(--surface)] p-6 shadow-2xl"
          >
            <h3 id="status-dialog-title" className="text-xl font-semibold">
              {target.status === 'ACTIVE' ? 'Suspend' : 'Activate'} {target.name}?
            </h3>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              This action changes platform access and is recorded in the audit log. Provide a reason
              to continue.
            </p>
            <label className="mt-5 block text-xs font-semibold">
              Reason
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={10}
                maxLength={500}
                required
                className="mt-2 min-h-24 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-sm outline-none focus:border-[var(--primary)]"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setTarget(null)}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || reason.trim().length < 8}
                className="min-h-10 rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Confirm change'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
