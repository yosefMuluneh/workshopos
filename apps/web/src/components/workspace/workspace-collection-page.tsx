'use client';

import { useEffect, useState } from 'react';

import { useAuth } from '@/components/auth-provider';

type ResourceKind = 'workshops' | 'sessions' | 'venues' | 'reservations' | 'team';
type Row = Record<string, unknown>;

const config: Record<
  ResourceKind,
  {
    title: string;
    eyebrow: string;
    description: string;
    endpoint: (id: string) => string;
    key: string;
  }
> = {
  workshops: {
    title: 'Workshops',
    eyebrow: 'Your catalogue',
    description: 'Review the workshops owned by this organization and their publication state.',
    endpoint: (id) => '/api/backend/organizations/' + id + '/workshops',
    key: 'workshops',
  },
  sessions: {
    title: 'Sessions',
    eyebrow: 'Schedule and capacity',
    description: 'Review scheduled sessions, capacity, and the workshops they belong to.',
    endpoint: (id) => '/api/backend/organizations/' + id + '/sessions',
    key: 'sessions',
  },
  venues: {
    title: 'Venues',
    eyebrow: 'Locations',
    description: 'Review organization locations and their active state.',
    endpoint: (id) => '/api/backend/organizations/' + id + '/venues',
    key: 'venues',
  },
  reservations: {
    title: 'Reservations',
    eyebrow: 'Customer activity',
    description: 'Review reservations recorded for this organization.',
    endpoint: (id) =>
      '/api/backend/organizations/' + id + '/workspace/reservations?page=1&pageSize=50',
    key: 'reservations',
  },
  team: {
    title: 'Team',
    eyebrow: 'People and access',
    description: 'Review active organization memberships and assigned roles.',
    endpoint: (id) => '/api/backend/organizations/' + id + '/members',
    key: 'members',
  },
};

function record(value: unknown): Row | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Row)
    : null;
}

function stringAt(value: unknown, key: string): string | null {
  const item = record(value)?.[key];
  return typeof item === 'string' ? item : null;
}

function nestedString(value: unknown, parent: string, key: string): string | null {
  return stringAt(record(value)?.[parent], key);
}

function describe(kind: ResourceKind, row: Row) {
  if (kind === 'workshops') {
    const category = nestedString(row, 'category', 'name');
    const sessions = record(row._count)?.sessions;
    return [category, typeof sessions === 'number' ? sessions + ' sessions' : null]
      .filter(Boolean)
      .join(' · ');
  }
  if (kind === 'sessions') {
    const workshop = nestedString(row, 'workshop', 'title');
    const start = stringAt(row, 'startsAt');
    const venue = nestedString(row, 'venue', 'name');
    const date = start
      ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(start),
        )
      : null;
    return [workshop, date, venue].filter(Boolean).join(' · ');
  }
  if (kind === 'venues')
    return [stringAt(row, 'address'), stringAt(row, 'timezone')].filter(Boolean).join(' · ');
  if (kind === 'reservations') {
    const customer = nestedString(row, 'user', 'displayName');
    const workshop =
      nestedString(record(row.session)?.workshop, 'workshop', 'title') ??
      nestedString(row.session, 'workshop', 'title');
    const reference = stringAt(row, 'reference');
    return [customer, workshop, reference ? 'Ref ' + reference : null].filter(Boolean).join(' · ');
  }
  const user = record(row.user);
  return [
    stringAt(user, 'email'),
    stringAt(row, 'createdAt')
      ? 'Member since ' +
        new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
          new Date(stringAt(row, 'createdAt')!),
        )
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function titleFor(kind: ResourceKind, row: Row) {
  if (kind === 'sessions')
    return nestedString(row, 'workshop', 'title') ?? stringAt(row, 'title') ?? 'Session';
  if (kind === 'reservations')
    return (
      nestedString(record(row.session)?.workshop, 'workshop', 'title') ??
      nestedString(row.session, 'workshop', 'title') ??
      'Reservation'
    );
  if (kind === 'team') return nestedString(row, 'user', 'displayName') ?? 'Team member';
  return stringAt(row, 'title') ?? stringAt(row, 'name') ?? 'Untitled';
}

function statusFor(kind: ResourceKind, row: Row) {
  if (kind === 'team') return stringAt(row, 'role') ?? 'ACTIVE';
  if (kind === 'sessions') return stringAt(row, 'status') ?? 'UNKNOWN';
  if (kind === 'reservations') return stringAt(row, 'status') ?? 'UNKNOWN';
  if (kind === 'venues') return row.isActive === true ? 'ACTIVE' : 'INACTIVE';
  return stringAt(row, 'status') ?? 'UNKNOWN';
}

export function WorkspaceCollectionPage({
  organizationId,
  kind,
}: {
  organizationId: string;
  kind: ResourceKind;
}) {
  const { apiFetch } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const page = config[kind];

  useEffect(() => {
    let active = true;
    void apiFetch(page.endpoint(organizationId))
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const source = record(payload)?.[page.key];
        if (!response.ok || !Array.isArray(source)) {
          throw new Error(
            response.status === 403
              ? 'Your organization role does not allow you to view this information.'
              : 'The requested information could not be loaded.',
          );
        }
        const parsed = source.filter((item): item is Row => record(item) !== null);
        if (active) setRows(parsed);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : 'The service is unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, organizationId, page]);

  return (
    <section>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
            {page.eyebrow}
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">
            {page.title}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{page.description}</p>
        </div>
        {!loading && !error ? (
          <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            {rows.length} {rows.length === 1 ? 'record' : 'records'}
          </span>
        ) : null}
      </header>
      {loading ? (
        <div className="mt-8 grid gap-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          ))}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="mt-8 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-5 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}
      {!loading && !error && rows.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-14 text-center">
          <h3 className="text-lg font-semibold">Nothing here yet</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            There are no {page.title.toLowerCase()} to display for this organization.
          </p>
        </div>
      ) : null}
      {!loading && !error && rows.length > 0 ? (
        <div className="mt-8 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {rows.map((row, index) => (
            <article
              key={stringAt(row, 'id') ?? String(index)}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold">{titleFor(kind, row)}</h3>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {describe(kind, row) || 'Organization record'}
                </p>
              </div>
              <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {statusFor(kind, row).replaceAll('_', ' ')}
              </span>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
