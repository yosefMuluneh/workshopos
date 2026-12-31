'use client';

import { useCallback, useContext, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';

import {
  createSessionRequestSchema,
  updateSessionRequestSchema,
  organizationSessionListResponseSchema,
  organizationVenueListResponseSchema,
  organizationWorkshopListResponseSchema,
  type OrganizationSession,
  type Workshop,
  type Venue,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { WorkspaceRoleContext } from '@/components/workspace/workspace-shell';
import { CustomSelect } from '@/components/ui/select';
import { DateTimePicker } from '@/components/ui/date-time-picker';

type SessionItem = OrganizationSession;

function dateTime(value: string, timezone: string | null) {
  try {
    return new Intl.DateTimeFormat('en', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone || 'UTC',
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

export function SessionManagement({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const role = useContext(WorkspaceRoleContext);
  const canManageSessions = ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER'].includes(role);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [workshopId, setWorkshopId] = useState('');
  const [venueId, setVenueId] = useState('');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [capacity, setCapacity] = useState('12');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingSession, setEditingSession] = useState<SessionItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStartsAt, setEditStartsAt] = useState('');
  const [editEndsAt, setEditEndsAt] = useState('');
  const [editCapacity, setEditCapacity] = useState('12');
  const [editVenueId, setEditVenueId] = useState('');
  const [sessionQuery, setSessionQuery] = useState('');
  const [sessionStatusFilter, setSessionStatusFilter] = useState<'ALL' | SessionItem['status']>(
    'ALL',
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sessionResponse, workshopResponse, venueResponse] = await Promise.all([
        apiFetch('/api/backend/organizations/' + organizationId + '/sessions'),
        apiFetch('/api/backend/organizations/' + organizationId + '/workshops'),
        apiFetch('/api/backend/organizations/' + organizationId + '/venues'),
      ]);
      const [sessionPayload, workshopPayload, venuePayload] = await Promise.all([
        sessionResponse.json().catch(() => null),
        workshopResponse.json().catch(() => null),
        venueResponse.json().catch(() => null),
      ]);
      const sessionData = organizationSessionListResponseSchema.safeParse(sessionPayload);
      const workshopData = organizationWorkshopListResponseSchema.safeParse(workshopPayload);
      const venueData = organizationVenueListResponseSchema.safeParse(venuePayload);
      if (!sessionResponse.ok || !sessionData.success)
        throw new Error('Sessions could not be loaded.');
      setSessions(sessionData.data.sessions);
      if (workshopResponse.ok && workshopData.success)
        setWorkshops(workshopData.data.workshops.filter((item) => item.status !== 'ARCHIVED'));
      if (venueResponse.ok && venueData.success)
        setVenues(venueData.data.venues.filter((item) => item.isActive));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Session data is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      setError('Enter valid start and end dates.');
      return;
    }
    const parsed = createSessionRequestSchema.safeParse({
      workshopId,
      venueId: venueId || null,
      title: title || null,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      capacity: Number(capacity),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the session details.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/sessions',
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
            : 'Session could not be created.';
        throw new Error(message);
      }
      setTitle('');
      setStartsAt('');
      setEndsAt('');
      setCapacity('12');
      setVenueId('');
      setNotice('Session created.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Session could not be created.');
    } finally {
      setSaving(false);
    }
  }

  function toLocalInput(value: string) {
    const date = new Date(value);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  }

  function beginEdit(session: SessionItem) {
    setEditingSession(session);
    setEditTitle(session.title ?? '');
    setEditStartsAt(toLocalInput(session.startsAt));
    setEditEndsAt(toLocalInput(session.endsAt));
    setEditCapacity(String(session.capacity));
    setEditVenueId(session.venueId ?? '');
    setError(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingSession) return;
    const start = new Date(editStartsAt);
    const end = new Date(editEndsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      setError('Enter valid start and end dates.');
      return;
    }
    const parsed = updateSessionRequestSchema.safeParse({
      title: editTitle || null,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      capacity: Number(editCapacity),
      venueId: editVenueId || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the session details.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/sessions/' + editingSession.id,
        {
          method: 'PATCH',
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
            : 'Session changes could not be saved.';
        throw new Error(message);
      }
      setEditingSession(null);
      setNotice('Session changes saved.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Session changes could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function transition(session: SessionItem, action: 'cancel' | 'complete') {
    if (!window.confirm((action === 'cancel' ? 'Cancel' : 'Complete') + ' this session?')) return;
    setError(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/sessions/' + session.id + '/' + action,
        { method: 'POST' },
      );
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'Session state could not be changed.';
        throw new Error(message);
      }
      setNotice(action === 'cancel' ? 'Session cancelled.' : 'Session marked complete.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Session state could not be changed.');
    }
  }

  const field =
    'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]';
  const visibleSessions = sessions.filter((session) => {
    const text = (session.workshop.title + ' ' + (session.title ?? '')).toLowerCase();
    return (
      text.includes(sessionQuery.trim().toLowerCase()) &&
      (sessionStatusFilter === 'ALL' || session.status === sessionStatusFilter)
    );
  });
  return (
    <section>
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
          Schedule and capacity
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em]">Sessions</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Schedule real sessions, assign venues, and manage their lifecycle.
        </p>
      </header>
      {error ? (
        <p
          role="alert"
          className="mt-5 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mt-5 rounded-lg bg-[var(--success-surface)] p-3 text-sm text-[var(--success)]"
        >
          {notice}
        </p>
      ) : null}
      {canManageSessions ? (
        <form
          onSubmit={create}
          className="motion-enter mt-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_12px_38px_rgba(24,37,30,.045)] sm:p-7"
        >
          <h3 className="font-semibold">Schedule a session</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold sm:col-span-2">
              Workshop
              <CustomSelect
                ariaLabel="Workshop"
                value={workshopId}
                onChange={setWorkshopId}
                placeholder="Choose a workshop"
                options={workshops.map((item) => ({
                  value: item.id,
                  label: item.title,
                  description: item.status.toLowerCase(),
                }))}
              />
            </label>
            <label className="text-xs font-semibold sm:col-span-2">
              Session title
              <input
                className={field}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={180}
                placeholder="Optional session name"
              />
            </label>
            <DateTimePicker label="Starts at" value={startsAt} onChange={setStartsAt} />
            <DateTimePicker
              label="Ends at"
              value={endsAt}
              onChange={setEndsAt}
              minDate={startsAt.split('T')[0]}
            />
            <label className="text-xs font-semibold">
              Capacity
              <input
                className={field}
                type="number"
                min={1}
                max={100000}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
                required
              />
            </label>
            <label className="text-xs font-semibold">
              Venue
              <CustomSelect
                ariaLabel="Venue"
                value={venueId}
                onChange={setVenueId}
                placeholder="No venue assigned"
                options={[
                  { value: '', label: 'No venue assigned' },
                  ...venues.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            </label>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving || !workshopId || !startsAt || !endsAt}
              className="min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50"
            >
              {saving ? 'Creating…' : 'Create session'}
            </button>
          </div>
        </form>
      ) : null}
      <div className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[var(--primary)]">
              Your calendar
            </p>
            <h3 className="mt-1 text-xl font-semibold tracking-[-.04em]">All sessions</h3>
          </div>
          <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold text-[var(--muted)]">
            {sessions.length} scheduled records
          </span>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Search sessions</span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-[var(--muted)]"
            >
              ⌕
            </span>
            <input
              value={sessionQuery}
              onChange={(event) => setSessionQuery(event.target.value)}
              placeholder="Search sessions or workshops…"
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-xs outline-none transition focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10"
            />
          </label>
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter sessions by status"
          >
            {(['ALL', 'SCHEDULED', 'COMPLETED', 'CANCELLED'] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={sessionStatusFilter === status}
                onClick={() => setSessionStatusFilter(status)}
                className={
                  'min-h-9 rounded-full border px-3.5 text-[10px] font-semibold transition ' +
                  (sessionStatusFilter === status
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]')
                }
              >
                {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="mt-4 grid gap-3">
            <div className="h-28 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
            <p className="font-semibold">No sessions scheduled.</p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Choose a workshop and create its first session above.
            </p>
          </div>
        ) : visibleSessions.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-10 text-center text-sm text-[var(--muted)]">
            No sessions match this search or status filter.
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            {visibleSessions.map((session) => (
              <article
                key={session.id}
                className="motion-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_8px_28px_rgba(24,37,30,.035)]"
              >
                <div className="min-w-0">
                  <p className="text-[9px] font-semibold uppercase tracking-[.14em] text-[var(--primary)]">
                    {session.workshop.title}
                  </p>
                  <p className="mt-1 text-sm font-semibold">
                    {session.title || 'Workshop session'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {dateTime(session.startsAt, session.venue?.timezone ?? 'UTC')}
                  </p>
                  <p className="mt-2 text-[10px] text-[var(--muted)]">
                    {session.venue?.name ?? 'No venue'} · {session.reservedCount} /{' '}
                    {session.capacity} reserved
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">
                    {session.status}
                  </span>
                  <Link
                    href={
                      '/workspace/' + organizationId + '/sessions/' + session.id + '/participants'
                    }
                    className="min-h-9 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--primary)]"
                  >
                    Participants ↗
                  </Link>
                  {canManageSessions ? (
                    <button
                      type="button"
                      onClick={() => beginEdit(session)}
                      className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--muted)]"
                    >
                      Edit
                    </button>
                  ) : null}
                  {canManageSessions && session.status === 'SCHEDULED' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void transition(session, 'complete')}
                        className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--primary)]"
                      >
                        Complete
                      </button>
                      <button
                        type="button"
                        onClick={() => void transition(session, 'cancel')}
                        className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-xs font-semibold text-[var(--danger)]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      {editingSession ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-session-title"
            onSubmit={saveEdit}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-[var(--surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">
                  Session details
                </p>
                <h3 id="edit-session-title" className="mt-2 text-xl font-semibold">
                  Edit session
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingSession(null)}
                className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold sm:col-span-2">
                Session title
                <input
                  className={field}
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  maxLength={180}
                />
              </label>
              <DateTimePicker label="Starts at" value={editStartsAt} onChange={setEditStartsAt} />
              <DateTimePicker
                label="Ends at"
                value={editEndsAt}
                onChange={setEditEndsAt}
                minDate={editStartsAt.split('T')[0]}
              />
              <label className="text-xs font-semibold">
                Capacity
                <input
                  className={field}
                  type="number"
                  min={editingSession.reservedCount || 1}
                  max={100000}
                  value={editCapacity}
                  onChange={(event) => setEditCapacity(event.target.value)}
                  required
                />
              </label>
              <label className="text-xs font-semibold">
                Venue
                <CustomSelect
                  ariaLabel="Edit venue"
                  value={editVenueId}
                  onChange={setEditVenueId}
                  placeholder="No venue assigned"
                  options={[
                    { value: '', label: 'No venue assigned' },
                    ...venues.map((item) => ({ value: item.id, label: item.name })),
                  ]}
                />
              </label>
            </div>
            <p className="mt-3 text-[11px] text-[var(--muted)]">
              Times are entered in your browser’s local timezone and converted to UTC for storage.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingSession(null)}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-10 rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
