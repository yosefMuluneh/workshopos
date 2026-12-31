'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { cn } from '@/lib/cn';

import {
  customerReservationListResponseSchema,
  pendingOrganizationInvitationListResponseSchema,
  type CustomerReservation,
  type PendingOrganizationInvitation,
} from '@workshopos/contracts';

import { Button } from '@/components/ui/button';
import { SiteHeader } from '@/components/site-header';
import { useAuth } from '@/components/auth-provider';

type AccountMode = 'login' | 'register';
type ReservationView = 'all' | CustomerReservation['status'];

function formatReservationDate(value: string, timezone: string | null) {
  const date = new Date(value);
  try {
    const formatted = new Intl.DateTimeFormat('en', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone ?? 'UTC',
    }).format(date);
    return timezone ? formatted : formatted + ' UTC';
  } catch {
    return (
      new Intl.DateTimeFormat('en', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(date) + ' UTC'
    );
  }
}

function statusLabel(status: CustomerReservation['status']) {
  return status.toLowerCase().replaceAll('_', ' ');
}

function ReservationCard({
  reservation,
  onCancel,
  isCancelling,
}: {
  reservation: CustomerReservation;
  onCancel: (reservation: CustomerReservation) => void;
  isCancelling: boolean;
}) {
  const href =
    '/workshops/' +
    encodeURIComponent(reservation.organization.slug) +
    '/' +
    encodeURIComponent(reservation.workshop.slug);

  return (
    <article className="motion-card group flex items-start justify-between gap-5 rounded-2xl border border-[var(--line)] bg-[var(--white)] p-5 sm:p-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
            {reservation.organization.name}
          </span>
          <span className="rounded-full bg-[#edf1e8] px-2.5 py-1 text-[9px] font-semibold capitalize text-[var(--green)]">
            {statusLabel(reservation.status)}
          </span>
        </div>
        <h3 className="mt-3 text-lg font-semibold tracking-[-0.04em] text-[var(--ink)] transition-colors group-hover:text-[var(--green)]">
          <Link href={href}>{reservation.workshop.title}</Link>
        </h3>
        <p className="mt-2 text-xs leading-6 text-[#667168]">
          {reservation.session.title || 'Workshop session'} ·{' '}
          {formatReservationDate(reservation.session.startsAt, reservation.venue?.timezone ?? null)}
        </p>
        {reservation.venue?.name || reservation.venue?.address ? (
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            {[reservation.venue.name, reservation.venue.address].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--line)] pt-3 text-[10px] text-[var(--muted)]">
          <span>
            Reference{' '}
            <strong className="font-semibold text-[var(--ink)]">{reservation.reference}</strong>
          </span>
          <span>
            {reservation.quantity} {reservation.quantity === 1 ? 'place' : 'places'}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <Link
          className="grid size-9 place-items-center rounded-full border border-[var(--line)] text-sm text-[var(--green)] transition hover:border-[var(--green)] hover:bg-[var(--green)] hover:text-white"
          href={href}
          aria-label={'View ' + reservation.workshop.title}
        >
          <span aria-hidden="true">↗</span>
        </Link>
        {reservation.status === 'CONFIRMED' ? (
          <button
            type="button"
            disabled={isCancelling}
            onClick={() => onCancel(reservation)}
            className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-[10px] font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-surface)] disabled:opacity-50"
          >
            {isCancelling ? 'Cancelling…' : 'Cancel'}
          </button>
        ) : null}
      </div>
    </article>
  );
}

function SignInPanel({ returnTo }: { returnTo?: string }) {
  const { signIn, register } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<AccountMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === 'register') {
        await register({ displayName, email, password });
      } else {
        await signIn({ email, password });
      }
      router.replace(returnTo ?? '/account');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const fieldClass =
    'mt-2 min-h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 text-sm text-[var(--ink)] outline-none transition placeholder:text-[#a1a79f] hover:border-[#b8c4b8] focus:border-[var(--green)] focus:ring-4 focus:ring-[var(--green)]/10';

  return (
    <section
      aria-labelledby="account-title"
      className="mx-auto grid min-h-[min(760px,calc(100svh-170px))] w-full max-w-[1120px] items-stretch gap-5 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(400px,480px)] lg:gap-8 lg:py-16"
    >
      <div className="relative flex min-h-[360px] flex-col justify-between overflow-hidden rounded-[28px] bg-[var(--green-dark)] p-7 text-white sm:p-10 lg:min-h-[600px] lg:p-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 top-20 size-72 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 top-32 size-48 rounded-full border border-white/10"
        />
        <div className="relative">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d5e3a2]">
            <span className="size-1.5 rounded-full bg-[#d5e3a2]" />
            Your WorkshopOS account
          </p>
          <h1
            id="account-title"
            className="mt-10 max-w-xl text-5xl font-medium leading-[0.98] tracking-[-0.075em] sm:text-6xl xl:text-7xl"
          >
            Make time for
            <br />
            <em className="font-serif font-normal text-[#d5e3a2]">what moves you.</em>
          </h1>
          <p className="mt-7 max-w-md text-sm leading-7 text-white/70 sm:text-base">
            Keep your workshop plans together, return to the things you love learning, and make
            every new experience count.
          </p>
        </div>

        <div className="relative mt-12 flex items-end justify-between border-t border-white/15 pt-5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
            Discover · Learn · Make
          </span>
          <span
            className="font-serif text-5xl italic leading-none text-[#d5e3a2]"
            aria-hidden="true"
          >
            w.
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-center rounded-[28px] border border-[var(--line)] bg-[var(--white)] p-6 shadow-[0_24px_70px_rgba(32,41,35,0.06)] sm:p-9 lg:p-10">
        <div className="mb-8">
          <div
            className="inline-flex rounded-full bg-[var(--paper-deep)] p-1"
            role="group"
            aria-label="Account access"
          >
            <button
              type="button"
              aria-pressed={mode === 'login'}
              className={cn(
                'min-h-10 rounded-full px-5 text-xs font-semibold transition-colors',
                mode === 'login'
                  ? 'bg-white text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]',
              )}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'register'}
              className={cn(
                'min-h-10 rounded-full px-5 text-xs font-semibold transition-colors',
                mode === 'register'
                  ? 'bg-white text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]',
              )}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          <h2 className="mt-7 text-3xl font-semibold tracking-[-0.06em] text-[var(--ink)]">
            {mode === 'login' ? 'Welcome back.' : 'Start something good.'}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            {mode === 'login'
              ? 'Sign in to pick up where your curiosity left off.'
              : 'Create an account to keep your workshop experiences in one place.'}
          </p>
        </div>

        <button
          type="button"
          disabled
          aria-disabled="true"
          title="Google sign-in will be available in a future release."
          className="flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[#858d84] opacity-75"
        >
          <span
            className="grid size-6 place-items-center rounded-full border border-[var(--line)] text-xs font-bold text-[#737c73]"
            aria-hidden="true"
          >
            G
          </span>
          Continue with Google
          <span className="ml-auto rounded-full bg-[var(--paper-deep)] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            Soon
          </span>
        </button>

        <div className="my-6 flex items-center gap-4">
          <span className="h-px flex-1 bg-[var(--line)]" />
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
            or with email
          </span>
          <span className="h-px flex-1 bg-[var(--line)]" />
        </div>

        <form className="grid gap-5" onSubmit={handleSubmit}>
          {mode === 'register' ? (
            <label className="block text-xs font-semibold text-[#4e5a50]" htmlFor="display-name">
              Your name
              <input
                id="display-name"
                className={fieldClass}
                autoComplete="name"
                placeholder="How should we address you?"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                minLength={2}
                maxLength={120}
                required
              />
            </label>
          ) : null}

          <label className="block text-xs font-semibold text-[#4e5a50]" htmlFor="account-email">
            Email address
            <input
              id="account-email"
              className={fieldClass}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={320}
              required
            />
          </label>

          <div>
            <label
              className="block text-xs font-semibold text-[#4e5a50]"
              htmlFor="account-password"
            >
              Password
            </label>
            <span className="relative mt-2 block">
              <input
                id="account-password"
                className={cn(fieldClass, 'pr-20')}
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Enter your password' : 'Create a password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={mode === 'register' ? 12 : 1}
                maxLength={128}
                required
              />
              <button
                type="button"
                className="absolute inset-y-0 right-3 my-auto h-9 px-2 text-xs font-semibold text-[var(--green)] hover:text-[var(--green-dark)] focus-visible:rounded-md"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </span>
            {mode === 'register' ? (
              <span className="mt-2 block text-[11px] font-normal text-[var(--muted)]">
                Use at least 12 characters.
              </span>
            ) : null}
          </div>

          {error ? (
            <p
              className="rounded-xl border border-[#ead7cf] bg-[#fbf3ef] px-4 py-3 text-xs leading-5 text-[#8a3f2d]"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-1 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-[var(--green)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--green-dark)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--green)] disabled:cursor-wait disabled:opacity-65"
          >
            {isSubmitting
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in to your account'
                : 'Create your account'}
            {!isSubmitting ? <span aria-hidden="true">↗</span> : null}
          </button>
        </form>

        <p className="mt-7 border-t border-[var(--line)] pt-5 text-center text-[11px] leading-5 text-[var(--muted)]">
          Your account details are used only to manage your WorkshopOS experience.
        </p>
      </div>
    </section>
  );
}

function ReservationEmptyState({ view }: { view: ReservationView }) {
  const title =
    view === 'all'
      ? 'Your next experience is waiting.'
      : 'No ' + statusLabel(view) + ' reservations yet.';
  const description =
    view === 'all'
      ? 'When you have a reservation, the details will appear here.'
      : 'Reservations with this status will appear here when they are available.';

  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--white)] px-6 py-12 text-center">
      <span
        className="grid size-12 place-items-center rounded-full border border-[#b9c5b6] font-serif text-2xl italic text-[var(--green)]"
        aria-hidden="true"
      >
        w
      </span>
      <h3 className="mt-5 text-xl font-semibold tracking-[-0.05em] text-[var(--ink)]">{title}</h3>
      <p className="mt-2 max-w-sm text-xs leading-6 text-[var(--muted)]">{description}</p>
      <Link
        className="mt-6 inline-flex min-h-11 items-center gap-3 rounded-full bg-[var(--green)] px-5 text-xs font-semibold text-white transition hover:bg-[var(--green-dark)]"
        href="/#discover"
      >
        Explore workshops <span aria-hidden="true">↗</span>
      </Link>
    </div>
  );
}

function PendingInvitationsPanel() {
  const { apiFetch } = useAuth();
  const [invitations, setInvitations] = useState<PendingOrganizationInvitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadInvitations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiFetch('/api/backend/organizations/invitations/pending');
      if (!response.ok) throw new Error('Pending invitations could not be loaded.');
      const parsed = pendingOrganizationInvitationListResponseSchema.safeParse(
        await response.json(),
      );
      if (!parsed.success)
        throw new Error('The invitation service returned an unexpected response.');
      setInvitations(parsed.data.invitations);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pending invitations could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  async function respond(
    invitation: PendingOrganizationInvitation,
    decision: 'ACCEPT' | 'DECLINE',
  ) {
    setBusyId(invitation.id);
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/invitations/' + invitation.id + '/respond',
        { method: 'POST', body: JSON.stringify({ decision }) },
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
            : 'This invitation could not be updated.';
        throw new Error(message);
      }
      setNotice(
        decision === 'ACCEPT'
          ? 'Invitation accepted. Your organization access is ready.'
          : 'Invitation declined.',
      );
      await loadInvitations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This invitation could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  if (!isLoading && !error && invitations.length === 0 && !notice) return null;

  return (
    <section
      className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--white)] p-6 sm:p-8"
      aria-labelledby="pending-invitations-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--green)]">
            Your organizations
          </p>
          <h2
            id="pending-invitations-title"
            className="mt-2 text-2xl font-semibold tracking-[-0.06em]"
          >
            Pending invitations
          </h2>
        </div>
        {!isLoading && invitations.length > 0 ? (
          <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-[11px] font-semibold text-[var(--green)]">
            {invitations.length} waiting
          </span>
        ) : null}
      </div>
      {isLoading ? (
        <p className="mt-5 text-xs text-[var(--muted)]" role="status">
          Checking for invitations…
        </p>
      ) : error ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3" role="alert">
          <p className="text-xs text-[#8a3f2d]">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => void loadInvitations()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="mt-5 grid gap-3">
          {invitations.map((invitation) => (
            <article
              key={invitation.id}
              className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 sm:flex sm:items-center sm:justify-between sm:gap-5"
            >
              <div className="min-w-0">
                <h3 className="font-semibold tracking-[-0.03em]">{invitation.organization.name}</h3>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Invited by {invitation.invitedBy.displayName} ·{' '}
                  {invitation.role.replaceAll('_', ' ').toLowerCase()}
                </p>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Expires{' '}
                  {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
                    new Date(invitation.expiresAt),
                  )}
                </p>
              </div>
              <div className="mt-4 flex shrink-0 gap-2 sm:mt-0">
                <Button
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => void respond(invitation, 'ACCEPT')}
                >
                  {busyId === invitation.id ? 'Saving…' : 'Accept'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyId !== null}
                  onClick={() => void respond(invitation, 'DECLINE')}
                >
                  Decline
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      {notice ? (
        <p className="mt-4 text-xs text-[var(--success)]" role="status">
          {notice}
        </p>
      ) : null}
    </section>
  );
}

function AccountOverview() {
  const { user, signOut, apiFetch } = useAuth();
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await apiFetch('/api/customer/reservations?page=1&pageSize=48');
        if (!response.ok) throw new Error('Your account summary is temporarily unavailable.');
        const payload: unknown = await response.json();
        const parsed = customerReservationListResponseSchema.safeParse(payload);
        if (!parsed.success)
          throw new Error('The account service returned an unexpected response.');
        if (active) setTotal(parsed.data.pagination.total);
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Unable to load your account.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const firstName = user?.displayName.trim().split(/\s+/)[0] || 'there';

  return (
    <section className="motion-enter py-12 sm:py-16" aria-labelledby="account-overview-title">
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--line)] pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--green)]">
            Your WorkshopOS account
          </p>
          <h1
            id="account-overview-title"
            className="mt-4 text-4xl font-medium tracking-[-0.075em] sm:text-6xl"
          >
            Welcome back,{' '}
            <em className="font-serif font-normal text-[var(--green)]">{firstName}.</em>
          </h1>
          <p className="mt-3 text-xs text-[var(--muted)]">{user?.email}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <section
          className="motion-card rounded-2xl border border-[var(--line)] bg-[var(--white)] p-6 shadow-[0_10px_32px_rgba(24,37,30,.04)] sm:p-8"
          aria-labelledby="account-details-title"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--green)]">
            Your details
          </p>
          <h2 id="account-details-title" className="mt-5 text-2xl font-semibold tracking-[-0.06em]">
            A little about <em className="font-serif font-normal text-[var(--green)]">you.</em>
          </h2>
          <dl className="mt-7">
            <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-3 border-t border-[var(--line)] py-4">
              <dt className="text-[11px] text-[var(--muted)]">Name</dt>
              <dd className="m-0 break-words text-xs text-[var(--ink)]">{user?.displayName}</dd>
            </div>
            <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-3 border-t border-[var(--line)] py-4">
              <dt className="text-[11px] text-[var(--muted)]">Email</dt>
              <dd className="m-0 break-all text-xs text-[var(--ink)]">{user?.email}</dd>
            </div>
          </dl>
        </section>

        <section
          className="motion-card rounded-2xl border border-[#d7dfd2] bg-[radial-gradient(circle_at_100%_0%,#f7f7e9,transparent_45%),#edf1e8] p-6 shadow-[0_10px_32px_rgba(24,37,30,.04)] sm:p-8"
          aria-labelledby="account-reservations-title"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--green)]">
            Your plans
          </p>
          <h2
            id="account-reservations-title"
            className="mt-5 text-2xl font-semibold tracking-[-0.06em]"
          >
            Workshop <em className="font-serif font-normal text-[var(--green)]">reservations.</em>
          </h2>
          {isLoading ? (
            <div className="mt-7 space-y-3" aria-label="Loading reservation summary">
              <span className="block h-12 w-20 animate-pulse rounded-lg bg-[#dce5d7]" />
              <span className="block h-3 w-36 animate-pulse rounded bg-[#dce5d7]" />
            </div>
          ) : error ? (
            <p className="mt-7 text-xs leading-6 text-[#8a3f2d]" role="status">
              {error}
            </p>
          ) : (
            <>
              <p className="mt-6 font-serif text-6xl leading-none text-[var(--green)]">{total}</p>
              <p className="mt-2 text-xs text-[var(--muted)]">
                {total === 1 ? 'reservation on file' : 'reservations on file'}
              </p>
            </>
          )}
          <Link
            className="mt-7 inline-flex min-h-12 w-full items-center justify-between rounded-xl bg-[var(--green)] px-4 text-xs font-semibold text-white transition hover:bg-[var(--green-dark)]"
            href="/account/reservations"
          >
            View reservation history <span aria-hidden="true">↗</span>
          </Link>
        </section>
      </div>

      <PendingInvitationsPanel />

      {!isLoading && !error && total === 0 ? (
        <div className="mt-4 flex flex-col justify-between gap-5 rounded-2xl border border-[var(--line)] px-6 py-6 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.04em]">
              Your next experience is waiting.
            </h2>
            <p className="mt-1 text-xs leading-6 text-[var(--muted)]">
              Explore practical workshops and find something that sparks your curiosity.
            </p>
          </div>
          <Link
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-3 rounded-full border border-[var(--line)] px-5 text-xs font-semibold transition hover:border-[var(--green)] hover:text-[var(--green)]"
            href="/#discover"
          >
            Explore workshops <span aria-hidden="true">↗</span>
          </Link>
        </div>
      ) : null}
    </section>
  );
}

function ReservationsPanel() {
  const { user, signOut, apiFetch } = useAuth();
  const [reservations, setReservations] = useState<CustomerReservation[]>([]);
  const [view, setView] = useState<ReservationView>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyReservationId, setBusyReservationId] = useState<string | null>(null);

  const loadReservations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '24' });
      if (view !== 'all') params.set('status', view);
      const response = await apiFetch('/api/customer/reservations?' + params.toString());
      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? 'Your session has expired. Please sign in again.'
            : 'We could not load your reservations. Please try again.',
        );
      }
      const payload: unknown = await response.json();
      const parsed = customerReservationListResponseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error('The reservation service returned an unexpected response.');
      }
      setReservations(parsed.data.reservations);
      setTotal(parsed.data.pagination.total);
      setTotalPages(parsed.data.pagination.totalPages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not load your reservations.');
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch, page, view]);

  useEffect(() => {
    void loadReservations();
  }, [loadReservations]);

  async function cancelReservation(reservation: CustomerReservation) {
    if (!window.confirm('Cancel reservation ' + reservation.reference + '?')) return;
    setBusyReservationId(reservation.id);
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch(
        '/api/backend/me/reservations/' + reservation.id + '/cancel',
        {
          method: 'POST',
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
            : 'This reservation can no longer be cancelled.';
        throw new Error(message);
      }
      setNotice('Reservation cancelled. The released place is available again.');
      await loadReservations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Reservation could not be cancelled.');
    } finally {
      setBusyReservationId(null);
    }
  }

  const firstName = user?.displayName.trim().split(/\s+/)[0] || 'there';
  const filterClass =
    'min-h-10 rounded-full border px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--green)]';

  return (
    <section className="motion-enter py-12 sm:py-16" aria-labelledby="reservations-title">
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--line)] pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--green)]">
            Your learning, in one place
          </p>
          <h1
            id="reservations-title"
            className="mt-4 text-4xl font-medium tracking-[-0.075em] sm:text-6xl"
          >
            Good to see you,{' '}
            <em className="font-serif font-normal text-[var(--green)]">{firstName}.</em>
          </h1>
          <p className="mt-3 text-xs text-[var(--muted)]">{user?.email}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>

      <div className="mt-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.055em]">Your reservations</h2>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Keep track of the workshops you have planned.
          </p>
        </div>
        <Link
          className="text-xs font-semibold text-[var(--green)] hover:text-[var(--green-dark)]"
          href="/#discover"
        >
          Find another workshop ↗
        </Link>
      </div>

      {notice ? (
        <p
          role="status"
          className="mt-5 rounded-xl bg-[var(--success-surface)] px-4 py-3 text-xs text-[var(--success)]"
        >
          {notice}
        </p>
      ) : null}
      <div className="mt-7 flex flex-col gap-3 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter reservations">
          {(
            [
              ['all', 'All'],
              ['CONFIRMED', 'Confirmed'],
              ['CANCELLED', 'Cancelled'],
              ['ATTENDED', 'Attended'],
              ['NO_SHOW', 'No-show'],
              ['EXPIRED', 'Expired'],
            ] as const
          ).map(([value, label]) => (
            <button
              className={cn(
                filterClass,
                view === value
                  ? 'border-[var(--green)] bg-[var(--green)] text-white'
                  : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--green)] hover:text-[var(--green)]',
              )}
              type="button"
              aria-pressed={view === value}
              key={value}
              onClick={() => {
                setView(value);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[var(--muted)]">
          {total} {total === 1 ? 'reservation' : 'reservations'}
        </span>
      </div>

      {isLoading ? (
        <div className="motion-enter mt-5 grid gap-3" aria-label="Loading reservations">
          {[0, 1, 2].map((item) => (
            <div
              className="h-36 animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--white)]"
              key={item}
            />
          ))}
        </div>
      ) : error ? (
        <div
          className="mt-5 rounded-2xl border border-[#e4d8c8] bg-[#faf5ee] px-6 py-12 text-center"
          role="alert"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8a6045]">
            A temporary issue
          </p>
          <h3 className="mt-3 text-xl font-semibold tracking-[-0.05em]">
            We couldn’t load your reservations.
          </h3>
          <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[var(--muted)]">{error}</p>
          <Button className="mt-5" variant="secondary" onClick={() => void loadReservations()}>
            Try again
          </Button>
        </div>
      ) : reservations.length ? (
        <>
          <div className="mt-5 grid gap-3">
            {reservations.map((reservation) => (
              <ReservationCard
                reservation={reservation}
                key={reservation.id}
                onCancel={cancelReservation}
                isCancelling={busyReservationId === reservation.id}
              />
            ))}
          </div>
          {totalPages > 1 ? (
            <div
              className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--line)] pt-5"
              aria-label="Reservation pages"
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span className="text-xs tabular-nums text-[var(--muted)]">
                Page <strong className="text-[var(--ink)]">{page}</strong> of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-5">
          <ReservationEmptyState view={view} />
        </div>
      )}
    </section>
  );
}

export function AccountExperience({
  showReservations = false,
  returnTo,
}: {
  showReservations?: boolean;
  returnTo?: string;
}) {
  const { user, isLoading } = useAuth();

  return (
    <main className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <div className="mx-auto w-full max-w-[1120px] px-5 sm:px-8 lg:px-12">
        {isLoading ? (
          <div
            className="grid min-h-[65svh] content-center gap-4"
            aria-label="Checking your account"
          >
            <span className="h-10 w-48 animate-pulse rounded-lg bg-[var(--paper-deep)]" />
            <span className="h-5 w-72 max-w-full animate-pulse rounded bg-[var(--paper-deep)]" />
            <span className="mt-8 h-48 rounded-2xl border border-[var(--line)] bg-[var(--white)]" />
          </div>
        ) : user ? (
          showReservations ? (
            <ReservationsPanel />
          ) : (
            <AccountOverview />
          )
        ) : (
          <SignInPanel {...(returnTo ? { returnTo } : {})} />
        )}

        <footer className="flex min-h-24 flex-wrap items-center justify-between gap-5 border-t border-[var(--line)] py-7">
          <Link className="inline-flex items-center gap-2.5" href="/">
            <span className="grid size-8 place-items-center rounded-full bg-[var(--green)] font-serif text-xl italic text-white">
              w
            </span>
            <span className="text-sm font-semibold tracking-[-0.06em]">
              workshop<span className="font-normal text-[var(--green)]">os</span>
            </span>
          </Link>
          <p className="hidden text-[11px] text-[var(--muted)] sm:block">
            Made for curious people.
          </p>
          <span className="text-[10px] text-[var(--muted)]">
            © {new Date().getFullYear()} WorkshopOS
          </span>
        </footer>
      </div>
    </main>
  );
}
