'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import {
  createVenueRequestSchema,
  updateVenueRequestSchema,
  organizationVenueListResponseSchema,
  venueSchema,
  type Venue,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { TimezoneSelect } from '@/components/ui/timezone-select';

export function VenueManagement({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTimezone, setEditTimezone] = useState('UTC');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/venues');
      const payload: unknown = await response.json().catch(() => null);
      const parsed = organizationVenueListResponseSchema.safeParse(payload);
      if (!response.ok || !parsed.success)
        throw new Error('Organization venues could not be loaded.');
      setVenues(parsed.data.venues);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Venues unavailable.');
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
    const parsed = createVenueRequestSchema.safeParse({
      name,
      address: address || null,
      timezone: timezone || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check venue details.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/venues', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (
        !response.ok ||
        typeof payload !== 'object' ||
        payload === null ||
        !('venue' in payload) ||
        !venueSchema.safeParse(payload.venue).success
      ) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'Venue could not be created.';
        throw new Error(message);
      }
      setName('');
      setAddress('');
      setNotice('Venue created.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Venue could not be created.');
    } finally {
      setSaving(false);
    }
  }

  function beginEdit(venue: Venue) {
    setEditingVenue(venue);
    setEditName(venue.name);
    setEditAddress(venue.address ?? '');
    setEditTimezone(venue.timezone ?? 'UTC');
    setError(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingVenue) return;
    const parsed = updateVenueRequestSchema.safeParse({
      name: editName,
      address: editAddress || null,
      timezone: editTimezone || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check venue details.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/venues/' + editingVenue.id,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      const value =
        typeof payload === 'object' && payload !== null && 'venue' in payload
          ? payload.venue
          : null;
      const result = venueSchema.safeParse(value);
      if (!response.ok || !result.success) throw new Error('Venue changes could not be saved.');
      setEditingVenue(null);
      setNotice('Venue changes saved.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Venue changes could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(venue: Venue) {
    if (
      !window.confirm(
        'Deactivate ' + venue.name + '? Upcoming sessions must be moved or cancelled first.',
      )
    )
      return;
    setError(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/venues/' + venue.id + '/deactivate',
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
            : 'Venue could not be deactivated.';
        throw new Error(message);
      }
      setNotice('Venue deactivated.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Venue could not be deactivated.');
    }
  }

  const field =
    'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]';
  return (
    <section className="motion-enter">
      <header className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--primary)]">
          Locations and spaces
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.065em] sm:text-4xl">
          A place to{' '}
          <em className="font-serif font-normal text-[var(--primary)]">come together.</em>
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
          Manage the locations available for your organization’s sessions, including local timezone
          and address details.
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
      <form
        onSubmit={create}
        className="motion-card mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_12px_36px_rgba(24,37,30,.04)] sm:p-7"
      >
        <h3 className="font-semibold">Add a venue</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Venue name
            <input
              className={field}
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={2}
              maxLength={160}
              required
            />
          </label>
          <label className="text-xs font-semibold">
            Timezone
            <TimezoneSelect value={timezone} onChange={setTimezone} ariaLabel="Venue timezone" />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Address
            <input
              className={field}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              maxLength={500}
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving || name.trim().length < 2}
            className="min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50"
          >
            {saving ? 'Creating…' : 'Add venue'}
          </button>
        </div>
      </form>
      <div className="mt-9">
        <h3 className="text-lg font-semibold">Organization venues</h3>
        {loading ? (
          <div className="mt-4 h-36 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        ) : venues.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
            <p className="font-semibold">No venues added.</p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Add a venue when you are ready to schedule an in-person session.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_8px_24px_rgba(24,37,30,.03)]">
            {venues.map((venue) => (
              <article
                key={venue.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div>
                  <h4 className="text-sm font-semibold">{venue.name}</h4>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {venue.address || 'No address'} · {venue.timezone || 'Timezone not set'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">
                    {venue.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    type="button"
                    onClick={() => beginEdit(venue)}
                    className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--primary)]"
                  >
                    Edit
                  </button>
                  {venue.isActive ? (
                    <button
                      type="button"
                      onClick={() => void deactivate(venue)}
                      className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-surface)]"
                    >
                      Deactivate
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      {editingVenue ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-venue-title"
            onSubmit={saveEdit}
            className="w-full max-w-lg rounded-xl bg-[var(--surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">
                  Venue details
                </p>
                <h3 id="edit-venue-title" className="mt-2 text-xl font-semibold">
                  Edit venue
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingVenue(null)}
                className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <label className="mt-5 block text-xs font-semibold">
              Venue name
              <input
                className={field}
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                minLength={2}
                maxLength={160}
                required
              />
            </label>
            <label className="mt-4 block text-xs font-semibold">
              Address
              <input
                className={field}
                value={editAddress}
                onChange={(event) => setEditAddress(event.target.value)}
                maxLength={500}
              />
            </label>
            <label className="mt-4 block text-xs font-semibold">
              Timezone
              <TimezoneSelect
                value={editTimezone}
                onChange={setEditTimezone}
                ariaLabel="Edit venue timezone"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingVenue(null)}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || editName.trim().length < 2}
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
