'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { customerReservationCreateResponseSchema } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { CustomSelect } from '@/components/ui/select';

export function ReservationAction({
  sessionId,
  maxQuantity = 8,
}: {
  sessionId: string;
  maxQuantity?: number;
}) {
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
          'idempotency-key':
            idempotencyKey.current ?? (idempotencyKey.current = crypto.randomUUID()),
        },
        body: JSON.stringify({ sessionId, quantity: Number(quantity) }),
      });
      const payload: unknown = await response.json().catch(() => null);
      const parsed = customerReservationCreateResponseSchema.safeParse(payload);
      if (!response.ok || !parsed.success) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'This session may have just filled. Refresh availability and try again.';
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

  if (isLoading) {
    return (
      <span className="inline-flex min-h-10 items-center rounded-xl bg-[var(--surface-muted)] px-3 text-xs text-[var(--muted)]">
        Checking account…
      </span>
    );
  }

  if (!user) {
    return (
      <Link
        href="/account"
        className="motion-press inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--primary-strong)]"
      >
        Sign in to reserve{' '}
        <span className="ml-2" aria-hidden="true">
          ↗
        </span>
      </Link>
    );
  }

  if (reference) {
    return (
      <div
        className="motion-enter min-w-[190px] rounded-2xl border border-[var(--success)]/20 bg-[var(--success-surface)] p-4 text-left"
        role="status"
        aria-live="polite"
      >
        <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.12em] text-[var(--success)]">
          <span className="grid size-5 place-items-center rounded-full bg-[var(--success)] text-white">
            ✓
          </span>
          You’re booked
        </span>
        <p className="mt-2 text-xs text-[var(--muted)]">Reservation reference</p>
        <strong className="mt-0.5 block text-sm tracking-wide text-[var(--ink)]">
          {reference}
        </strong>
        <Link
          href="/account/reservations"
          className="mt-3 inline-flex text-xs font-semibold text-[var(--success)] hover:underline"
        >
          Manage reservation →
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full sm:w-auto sm:min-w-[190px]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={'reserve-session-' + sessionId}
        onClick={() => {
          setOpen((value) => !value);
          setError(null);
        }}
        className="motion-press motion-sheen inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(36,88,63,.16)] transition hover:bg-[var(--primary-strong)] sm:w-auto"
      >
        {open ? 'Close booking' : 'Choose this time'}{' '}
        <span className="ml-2" aria-hidden="true">
          {open ? '×' : '↗'}
        </span>
      </button>
      {open ? (
        <form
          id={'reserve-session-' + sessionId}
          onSubmit={reserve}
          className="motion-enter mt-3 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-[var(--shadow-float)] sm:min-w-[230px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[var(--ink)]">Your places</p>
              <p className="mt-1 text-[10px] leading-4 text-[var(--muted)]">
                Choose how many people you’re booking for.
              </p>
            </div>
            <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-[9px] font-bold text-[var(--primary)]">
              {quantityLimit} max
            </span>
          </div>
          <label className="mt-4 block text-[11px] font-semibold text-[var(--ink)]">
            Number of places
            <CustomSelect
              ariaLabel="Number of places"
              value={quantity}
              onChange={(nextValue) => {
                setQuantity(nextValue);
                idempotencyKey.current = null;
              }}
              options={Array.from({ length: quantityLimit }, (_, index) => index + 1).map(
                (value) => ({
                  value: String(value),
                  label: value + ' ' + (value === 1 ? 'place' : 'places'),
                }),
              )}
              placeholder="Choose places"
            />
          </label>
          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-[var(--danger-surface)] p-3 text-[11px] leading-5 text-[var(--danger)]"
            >
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={saving}
            className="motion-press mt-4 min-h-11 w-full rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-white transition hover:bg-[var(--primary-strong)] disabled:cursor-wait disabled:opacity-55"
          >
            {saving ? 'Confirming your place…' : 'Confirm reservation'}
          </button>
          <p className="mt-2 text-center text-[9px] leading-4 text-[var(--muted)]">
            Availability is checked again when you confirm.
          </p>
        </form>
      ) : null}
    </div>
  );
}
