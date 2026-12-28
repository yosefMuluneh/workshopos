'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';

import { createSessionRequestSchema, type Workshop, type Venue } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

const sessionItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(['SCHEDULED', 'CANCELLED', 'COMPLETED']),
  capacity: z.number().int(),
  reservedCount: z.number().int(),
  workshop: z.object({ id: z.string().uuid(), title: z.string(), slug: z.string(), status: z.string() }),
  venue: z.object({ id: z.string().uuid(), name: z.string(), timezone: z.string().nullable() }).nullable(),
});
const sessionsSchema = z.object({ sessions: z.array(sessionItemSchema) });
const workshopsSchema = z.object({ workshops: z.array(z.object({ id: z.string().uuid(), title: z.string(), slug: z.string(), organizationId: z.string().uuid(), categoryId: z.string().nullable(), summary: z.string().nullable(), description: z.string().nullable(), status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']), visibility: z.enum(['PUBLIC', 'UNLISTED']), publishedAt: z.string().nullable() })) });
const venuesSchema = z.object({ venues: z.array(z.object({ id: z.string().uuid(), organizationId: z.string().uuid(), name: z.string(), address: z.string().nullable(), timezone: z.string().nullable(), isActive: z.boolean() })) });

type SessionItem = z.infer<typeof sessionItemSchema>;

function dateTime(value: string, timezone: string | null) {
  try { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone || 'UTC' }).format(new Date(value)); }
  catch { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value)) + ' UTC'; }
}

export function SessionManagement({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sessionResponse, workshopResponse, venueResponse] = await Promise.all([
        apiFetch('/api/backend/organizations/' + organizationId + '/sessions'),
        apiFetch('/api/backend/organizations/' + organizationId + '/workshops'),
        apiFetch('/api/backend/organizations/' + organizationId + '/venues'),
      ]);
      const [sessionPayload, workshopPayload, venuePayload] = await Promise.all([
        sessionResponse.json().catch(() => null), workshopResponse.json().catch(() => null), venueResponse.json().catch(() => null),
      ]);
      const sessionData = sessionsSchema.safeParse(sessionPayload);
      const workshopData = workshopsSchema.safeParse(workshopPayload);
      const venueData = venuesSchema.safeParse(venuePayload);
      if (!sessionResponse.ok || !sessionData.success) throw new Error('Sessions could not be loaded.');
      setSessions(sessionData.data.sessions);
      if (workshopResponse.ok && workshopData.success) setWorkshops(workshopData.data.workshops.filter((item) => item.status !== 'ARCHIVED'));
      if (venueResponse.ok && venueData.success) setVenues(venueData.data.venues.filter((item) => item.isActive));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Session data is unavailable.');
    } finally { setLoading(false); }
  }, [apiFetch, organizationId]);

  useEffect(() => { void load(); }, [load]);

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
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error && typeof payload.error.message === 'string' ? payload.error.message : 'Session could not be created.';
        throw new Error(message);
      }
      setTitle(''); setStartsAt(''); setEndsAt(''); setCapacity('12'); setVenueId('');
      setNotice('Session created.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Session could not be created.'); }
    finally { setSaving(false); }
  }

  async function transition(session: SessionItem, action: 'cancel' | 'complete') {
    if (!window.confirm((action === 'cancel' ? 'Cancel' : 'Complete') + ' this session?')) return;
    setError(null);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/sessions/' + session.id + '/' + action, { method: 'POST' });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error && typeof payload.error.message === 'string' ? payload.error.message : 'Session state could not be changed.';
        throw new Error(message);
      }
      setNotice(action === 'cancel' ? 'Session cancelled.' : 'Session marked complete.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Session state could not be changed.'); }
  }

  const field = 'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]';
  return <section><header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">Schedule and capacity</p><h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em]">Sessions</h2><p className="mt-2 text-sm text-[var(--muted)]">Schedule real sessions, assign venues, and manage their lifecycle.</p></header>
    {error ? <p role="alert" className="mt-5 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]">{error}</p> : null}{notice ? <p role="status" className="mt-5 rounded-lg bg-[var(--success-surface)] p-3 text-sm text-[var(--success)]">{notice}</p> : null}
    <form onSubmit={create} className="mt-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><h3 className="font-semibold">Schedule a session</h3><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold sm:col-span-2">Workshop<select className={field} value={workshopId} onChange={(event) => setWorkshopId(event.target.value)} required><option value="">Choose a workshop</option>{workshops.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.status.toLowerCase()}</option>)}</select></label><label className="text-xs font-semibold sm:col-span-2">Session title<input className={field} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} placeholder="Optional session name" /></label><label className="text-xs font-semibold">Starts at<input className={field} type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></label><label className="text-xs font-semibold">Ends at<input className={field} type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required /></label><label className="text-xs font-semibold">Capacity<input className={field} type="number" min={1} max={100000} value={capacity} onChange={(event) => setCapacity(event.target.value)} required /></label><label className="text-xs font-semibold">Venue<select className={field} value={venueId} onChange={(event) => setVenueId(event.target.value)}><option value="">No venue assigned</option>{venues.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div><div className="mt-5 flex justify-end"><button type="submit" disabled={saving || !workshopId || !startsAt || !endsAt} className="min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50">{saving ? 'Creating…' : 'Create session'}</button></div></form>
    <div className="mt-9"><h3 className="text-lg font-semibold">All sessions</h3>{loading ? <div className="mt-4 h-40 animate-pulse rounded-xl bg-[var(--surface-muted)]" /> : sessions.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center"><p className="font-semibold">No sessions scheduled.</p><p className="mt-2 text-sm text-[var(--muted)]">Choose a workshop and create its first session above.</p></div> : <div className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">{sessions.map((session) => <article key={session.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><p className="text-sm font-semibold">{session.workshop.title}</p><p className="mt-1 text-xs text-[var(--muted)]">{session.title || 'Workshop session'} · {dateTime(session.startsAt, session.venue?.timezone ?? 'UTC')}</p><p className="mt-1 text-xs text-[var(--muted)]">{session.venue?.name ?? 'No venue'} · {session.reservedCount} / {session.capacity} reserved</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">{session.status}</span>{session.status === 'SCHEDULED' ? <><button type="button" onClick={() => void transition(session, 'complete')} className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--primary)]">Complete</button><button type="button" onClick={() => void transition(session, 'cancel')} className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-xs font-semibold text-[var(--danger)]">Cancel</button></> : null}</div></article>)}</div>}</div>
  </section>;
}
