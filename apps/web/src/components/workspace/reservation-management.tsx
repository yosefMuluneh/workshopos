'use client';

import { useCallback, useContext, useEffect, useState, type FormEvent } from 'react';

import {
  organizationWorkspaceReservationListResponseSchema,
  type OrganizationWorkspaceReservation,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { CustomSelect } from '@/components/ui/select';
import { WorkspaceRoleContext } from '@/components/workspace/workspace-shell';

type Reservation = OrganizationWorkspaceReservation;
type Status = 'ALL' | Reservation['status'];

function dateLabel(value: string, timezone: string | null) {
  try {
    const formatted = new Intl.DateTimeFormat('en', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone || 'UTC',
    }).format(new Date(value));
    return timezone ? formatted : formatted + ' UTC';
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

export function ReservationManagement({
  organizationId,
  sessionId,
}: {
  organizationId: string;
  sessionId?: string;
}) {
  const { apiFetch } = useAuth();
  const role = useContext(WorkspaceRoleContext);
  const canCancelReservations = ['OWNER', 'ADMIN', 'WORKSHOP_MANAGER'].includes(role);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [status, setStatus] = useState<Status>('ALL');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (status !== 'ALL') params.set('status', status);
      if (query) params.set('search', query);
      const endpoint = sessionId
        ? '/api/backend/organizations/' +
          organizationId +
          '/workspace/sessions/' +
          sessionId +
          '/participants'
        : '/api/backend/organizations/' + organizationId + '/workspace/reservations';
      const response = await apiFetch(endpoint + '?' + params.toString());
      const payload: unknown = await response.json().catch(() => null);
      const parsed = organizationWorkspaceReservationListResponseSchema.safeParse(payload);
      if (!response.ok || !parsed.success)
        throw new Error(
          response.status === 403
            ? 'Your role does not allow reservation access.'
            : 'Reservations could not be loaded.',
        );
      setReservations(parsed.data.reservations);
      setTotal(parsed.data.pagination.total);
      setTotalPages(parsed.data.pagination.totalPages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Reservation data is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, organizationId, page, query, sessionId, status]);

  useEffect(() => {
    void load();
  }, [load]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  }

  async function mutate(reservation: Reservation, action: 'cancel' | 'ATTENDED' | 'NO_SHOW') {
    const prompt =
      action === 'cancel'
        ? 'Cancel reservation ' + reservation.reference + '?'
        : 'Record attendance as ' +
          action.replace('_', ' ').toLowerCase() +
          ' for ' +
          reservation.user.displayName +
          '?';
    if (!window.confirm(prompt)) return;
    setBusyId(reservation.id);
    setError(null);
    setNotice(null);
    try {
      const response =
        action === 'cancel'
          ? await apiFetch(
              '/api/backend/organizations/' +
                organizationId +
                '/workspace/reservations/' +
                reservation.id +
                '/cancel',
              { method: 'POST' },
            )
          : await apiFetch(
              '/api/backend/organizations/' +
                organizationId +
                '/workspace/reservations/' +
                reservation.id +
                '/attendance',
              {
                method: 'PATCH',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ status: action }),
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
            : 'Reservation could not be updated.';
        throw new Error(message);
      }
      setNotice(
        action === 'cancel'
          ? 'Reservation cancelled and capacity released.'
          : 'Attendance recorded.',
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Reservation could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="motion-enter">
      <header className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--primary)]">
          Customer activity
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.065em] sm:text-4xl">
          {sessionId ? 'Session participants' : 'Reservations and people.'}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
          {sessionId
            ? 'Review this session’s participants and record attendance.'
            : 'Search bookings, review attendee details, cancel eligible reservations, and record attendance.'}
        </p>
      </header>
      <form onSubmit={submitSearch} className="mt-7 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="reservation-search">
          Search participants
        </label>
        <input
          id="reservation-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name or email"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)] sm:max-w-sm"
        />
        <label className="sr-only" htmlFor="reservation-status">
          Filter by status
        </label>
        <CustomSelect
          ariaLabel="Reservation status"
          value={status}
          onChange={(value) => {
            setPage(1);
            setStatus(value as Status);
          }}
          options={[
            { value: 'ALL', label: 'All statuses' },
            { value: 'CONFIRMED', label: 'Confirmed' },
            { value: 'CANCELLED', label: 'Cancelled' },
            { value: 'ATTENDED', label: 'Attended' },
            { value: 'NO_SHOW', label: 'No-show' },
            { value: 'EXPIRED', label: 'Expired' },
          ]}
        />
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white"
        >
          Search
        </button>
      </form>
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-lg bg-[var(--success-surface)] p-3 text-sm text-[var(--success)]"
        >
          {notice}
        </p>
      ) : null}
      {loading ? (
        <div className="mt-6 h-56 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      ) : reservations.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-14 text-center">
          <h3 className="font-semibold">No reservations found</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">Try another search or status filter.</p>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {reservations.map((reservation) => (
            <article key={reservation.id} className="px-5 py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">{reservation.user.displayName}</h3>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {reservation.user.email} · Ref {reservation.reference} · {reservation.quantity}{' '}
                    {reservation.quantity === 1 ? 'place' : 'places'}
                  </p>
                  <p className="mt-3 text-sm font-semibold">{reservation.session.workshop.title}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {reservation.session.title || 'Workshop session'} ·{' '}
                    {dateLabel(
                      reservation.session.startsAt,
                      reservation.session.venue?.timezone ?? null,
                    )}
                  </p>
                </div>
                <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">
                  {reservation.status.replaceAll('_', ' ')}
                </span>
              </div>
              <details className="mt-4 rounded-lg bg-[var(--surface-muted)] px-4 py-3">
                <summary className="cursor-pointer text-xs font-semibold text-[var(--primary)]">
                  Reservation details
                </summary>
                <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[var(--muted)]">Reservation reference</dt>
                    <dd className="mt-1 font-semibold">{reservation.reference}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--muted)]">Created</dt>
                    <dd className="mt-1">
                      {dateLabel(
                        reservation.createdAt,
                        reservation.session.venue?.timezone ?? null,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--muted)]">Session ends</dt>
                    <dd className="mt-1">
                      {dateLabel(
                        reservation.session.endsAt,
                        reservation.session.venue?.timezone ?? null,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--muted)]">Session status</dt>
                    <dd className="mt-1">{reservation.session.status.replaceAll('_', ' ')}</dd>
                  </div>
                  {reservation.cancelledAt ? (
                    <div>
                      <dt className="text-[var(--muted)]">Cancelled</dt>
                      <dd className="mt-1">
                        {dateLabel(
                          reservation.cancelledAt,
                          reservation.session.venue?.timezone ?? null,
                        )}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </details>
              <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-3">
                {reservation.status === 'CONFIRMED' && canCancelReservations ? (
                  <button
                    type="button"
                    disabled={busyId === reservation.id}
                    onClick={() => void mutate(reservation, 'cancel')}
                    className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-xs font-semibold text-[var(--danger)] disabled:opacity-50"
                  >
                    Cancel reservation
                  </button>
                ) : null}
                {reservation.status === 'CONFIRMED' &&
                reservation.session.status !== 'CANCELLED' ? (
                  <>
                    <button
                      type="button"
                      disabled={busyId === reservation.id}
                      onClick={() => void mutate(reservation, 'ATTENDED')}
                      className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--primary)] disabled:opacity-50"
                    >
                      Mark attended
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reservation.id}
                      onClick={() => void mutate(reservation, 'NO_SHOW')}
                      className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--muted)] disabled:opacity-50"
                    >
                      Mark no-show
                    </button>
                  </>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-[var(--muted)]">
          {total.toLocaleString()} reservations · Page {page}
          {totalPages ? ' of ' + totalPages : ''}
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
    </section>
  );
}
