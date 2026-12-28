'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { customerReservationCreateResponseSchema } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

export function ReservationAction({ sessionId, maxQuantity = 8 }: { sessionId: string; maxQuantity?: number }) {
  const { user, isLoading, apiFetch } = useAuth();
  const [quantity, setQuantity] = useState('1');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const quantityLimit = Math.max(1, Math.min(8, Math.floor(maxQuantity)));

  async function reserve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await apiFetch('/api/backend/me/reservations', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey.current ?? (idempotencyKey.current = crypto.randomUUID()),
        },
        body: JSON.stringify({ sessionId, quantity: Number(quantity) }),
      });
      const payload: unknown = await response.json().catch(() => null);
      const parsed = customerReservationCreateResponseSchema.safeParse(payload);
      if (!response.ok || !parsed.success) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error && typeof payload.error.message === 'string' ? payload.error.message : 'This reservation could not be completed. The session may no longer be available.';
        throw new Error(message);
      }
      setReference(parsed.data.reservation.reference);
      idempotencyKey.current = null;
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Reservation could not be completed.');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <span className="inline-flex min-h-9 items-center rounded-lg bg-[var(--surface-muted)] px-3 text-xs text-[var(--muted)]">Checking account…</span>;
  if (!user) return <Link href="/account" className="inline-flex min-h-9 items-center rounded-lg bg-[var(--primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--primary-strong)]">Sign in to reserve</Link>;
  if (reference) return <div className="text-right"><span className="block text-[10px] font-semibold uppercase text-[var(--success)]">Reserved</span><span className="mt-1 block text-[10px] text-[var(--muted)]">Ref {reference}</span><Link href="/account/reservations" className="mt-1 block text-[10px] font-semibold text-[var(--primary)]">View reservation ↗</Link></div>;

  return <div className="text-right"><button type="button" onClick={() => { setOpen((value) => !value); setError(null); }} className="inline-flex min-h-9 items-center rounded-lg bg-[var(--primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--primary-strong)]">{open ? 'Close' : 'Reserve place'}</button>{open ? <form onSubmit={reserve} className="mt-3 w-full min-w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left shadow-[var(--shadow-card)]"><label className="block text-[11px] font-semibold">Places<select value={quantity} onChange={(event) => { setQuantity(event.target.value); idempotencyKey.current = null; }} className="mt-2 min-h-9 w-full rounded-lg border border-[var(--border)] bg-white px-2 text-xs">{Array.from({ length: quantityLimit }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>{error ? <p role="alert" className="mt-2 text-[10px] leading-4 text-[var(--danger)]">{error}</p> : null}<button type="submit" disabled={saving} className="mt-3 min-h-9 w-full rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-white disabled:opacity-50">{saving ? 'Reserving…' : 'Confirm reservation'}</button></form> : null}</div>;
}
