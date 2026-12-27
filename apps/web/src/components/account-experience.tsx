'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { cn } from '@/lib/cn';

import {
  customerReservationListResponseSchema,
  type CustomerReservation,
} from '@workshopos/contracts';

import { Button } from '@/components/ui/button';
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

function ReservationCard({ reservation }: { reservation: CustomerReservation }) {
  const href =
    '/workshops/' +
    encodeURIComponent(reservation.organization.slug) +
    '/' +
    encodeURIComponent(reservation.workshop.slug);

  return (
    <article className="reservation-card">
      <div className="reservation-card__main">
        <div className="reservation-card__topline">
          <span className="reservation-card__organization">{reservation.organization.name}</span>
          <span
            className={'reservation-status reservation-status--' + reservation.status.toLowerCase()}
          >
            {statusLabel(reservation.status)}
          </span>
        </div>
        <h3>
          <Link href={href}>{reservation.workshop.title}</Link>
        </h3>
        <p className="reservation-card__session">
          {reservation.session.title || 'Workshop session'} ·{' '}
          {formatReservationDate(reservation.session.startsAt, reservation.venue?.timezone ?? null)}
        </p>
        {reservation.venue?.name || reservation.venue?.address ? (
          <p className="reservation-card__venue">
            {[reservation.venue.name, reservation.venue.address].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        <div className="reservation-card__meta">
          <span>
            Reference <strong>{reservation.reference}</strong>
          </span>
          <span>
            {reservation.quantity} {reservation.quantity === 1 ? 'place' : 'places'}
          </span>
        </div>
      </div>
      <Link
        className="reservation-card__arrow"
        href={href}
        aria-label={'View ' + reservation.workshop.title}
      >
        <span aria-hidden="true">↗</span>
      </Link>
    </article>
  );
}

function SignInPanel() {
  const { signIn, register } = useAuth();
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
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-20 size-72 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 top-32 size-48 rounded-full border border-white/10" />
        <div className="relative">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d5e3a2]">
            <span className="size-1.5 rounded-full bg-[#d5e3a2]" />
            Your WorkshopOS account
          </p>
          <h1 id="account-title" className="mt-10 max-w-xl text-5xl font-medium leading-[0.98] tracking-[-0.075em] sm:text-6xl xl:text-7xl">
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
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">
            Discover · Learn · Make
          </span>
          <span className="font-serif text-5xl italic leading-none text-[#d5e3a2]" aria-hidden="true">
            w.
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-center rounded-[28px] border border-[var(--line)] bg-[var(--white)] p-6 shadow-[0_24px_70px_rgba(32,41,35,0.06)] sm:p-9 lg:p-10">
        <div className="mb-8">
          <div className="inline-flex rounded-full bg-[var(--paper-deep)] p-1" role="group" aria-label="Account access">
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
          <span className="grid size-6 place-items-center rounded-full border border-[var(--line)] text-xs font-bold text-[#737c73]" aria-hidden="true">
            G
          </span>
          Continue with Google
          <span className="ml-auto rounded-full bg-[var(--paper-deep)] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            Soon
          </span>
        </button>

        <div className="my-6 flex items-center gap-4">
          <span className="h-px flex-1 bg-[var(--line)]" />
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#9aa197]">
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

          <label className="block text-xs font-semibold text-[#4e5a50]" htmlFor="account-password">
            Password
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
          </label>

          {error ? (
            <p className="rounded-xl border border-[#ead7cf] bg-[#fbf3ef] px-4 py-3 text-xs leading-5 text-[#8a3f2d]" role="alert">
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
    <div className="reservation-empty">
      <span className="reservation-empty__mark" aria-hidden="true">
        w
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      <Link className="button button--primary button--md" href="/#discover">
        Explore workshops <span aria-hidden="true">↗</span>
      </Link>
    </div>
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
        if (active) {
          setTotal(parsed.data.pagination.total);
        }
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

  return (
    <section className="account-overview">
      <div className="account-dashboard__heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow__line" /> Your WorkshopOS account
          </p>
          <h1>
            Welcome back, <em>{user?.displayName.split(' ')[0]}.</em>
          </h1>
          <p className="account-dashboard__email">{user?.email}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>

      <div className="account-overview__grid">
        <section className="account-overview__card" aria-labelledby="account-details-title">
          <p className="eyebrow">
            <span className="eyebrow__line" /> Your details
          </p>
          <h2 id="account-details-title">
            A little about <em>you.</em>
          </h2>
          <dl className="account-details">
            <div>
              <dt>Name</dt>
              <dd>{user?.displayName}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user?.email}</dd>
            </div>
          </dl>
        </section>

        <section
          className="account-overview__card account-overview__card--accent"
          aria-labelledby="account-reservations-title"
        >
          <p className="eyebrow">
            <span className="eyebrow__line" /> Your plans
          </p>
          <h2 id="account-reservations-title">
            Workshop <em>reservations.</em>
          </h2>
          {isLoading ? (
            <div className="account-overview__loading" aria-label="Loading reservation summary">
              <span />
              <span />
            </div>
          ) : error ? (
            <p className="account-overview__muted" role="status">
              {error}
            </p>
          ) : (
            <>
              <p className="account-overview__count">{total}</p>
              <p className="account-overview__muted">
                {total === 1 ? 'reservation on file' : 'reservations on file'}
              </p>
            </>
          )}
          <Link
            className="button button--primary button--md account-overview__button"
            href="/account/reservations"
          >
            View reservation history <span aria-hidden="true">↗</span>
          </Link>
        </section>
      </div>

      {!isLoading && !error && total === 0 ? (
        <div className="account-overview__discover">
          <div>
            <h2>Your next experience is waiting.</h2>
            <p>Explore practical workshops and find something that sparks your curiosity.</p>
          </div>
          <Link className="button button--secondary button--md" href="/#discover">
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

  return (
    <section className="account-dashboard" aria-labelledby="reservations-title">
      <div className="account-dashboard__heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow__line" /> Your learning, in one place
          </p>
          <h1 id="reservations-title">
            Good to see you, <em>{user?.displayName.split(' ')[0]}.</em>
          </h1>
          <p className="account-dashboard__email">{user?.email}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>

      <div className="reservations-heading">
        <div>
          <h2>Your reservations</h2>
          <p>Keep track of the workshops you have planned.</p>
        </div>
        <Link className="text-link" href="/#discover">
          Find another workshop <span aria-hidden="true">↗</span>
        </Link>
      </div>

      <div className="reservation-filter">
        <label htmlFor="reservation-status">Filter reservations</label>
        <select
          id="reservation-status"
          value={view}
          onChange={(event) => {
            setView(event.target.value as ReservationView);
            setPage(1);
          }}
        >
          <option value="all">All reservations</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="ATTENDED">Attended</option>
          <option value="NO_SHOW">No-show</option>
          <option value="EXPIRED">Expired</option>
        </select>
        <span>
          {total} {total === 1 ? 'reservation' : 'reservations'}
        </span>
      </div>

      {isLoading ? (
        <div className="reservation-loading" aria-label="Loading reservations">
          <span />
          <span />
          <span />
        </div>
      ) : error ? (
        <div className="directory-state directory-state--error" role="alert">
          <span className="directory-state__eyebrow">A temporary issue</span>
          <h3>We couldn’t load your reservations.</h3>
          <p>{error}</p>
          <Button variant="secondary" onClick={() => void loadReservations()}>
            Try again
          </Button>
        </div>
      ) : reservations.length ? (
        <>
          <div className="reservation-list">
            {reservations.map((reservation) => (
              <ReservationCard reservation={reservation} key={reservation.id} />
            ))}
          </div>
          {totalPages > 1 ? (
            <div className="reservation-pagination" aria-label="Reservation pages">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span>
                Page {page} of {totalPages}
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
        <ReservationEmptyState view={view} />
      )}
    </section>
  );
}

export function AccountExperience({ showReservations = false }: { showReservations?: boolean }) {
  const { user, isLoading } = useAuth();

  return (
    <main className="site-shell">
      <div className="site-container">
        <header className="site-header">
          <Link className="wordmark" href="/" aria-label="WorkshopOS home">
            <span className="wordmark__symbol" aria-hidden="true">
              w
            </span>
            <span className="wordmark__name">
              workshop<span>os</span>
            </span>
          </Link>
          <nav className="site-nav" aria-label="Main navigation">
            <Link className="site-nav__link" href="/#discover">
              Explore workshops
            </Link>
            <Link className="site-nav__link" href="/account/reservations">
              Reservations
            </Link>
          </nav>
          <Link className="site-nav__link" href="/">
            Back to home <span aria-hidden="true">↗</span>
          </Link>
        </header>

        {isLoading ? (
          <div className="account-loading" aria-label="Checking your account">
            <span />
            <span />
            <span />
          </div>
        ) : user ? (
          showReservations ? (
            <ReservationsPanel />
          ) : (
            <AccountOverview />
          )
        ) : (
          <SignInPanel />
        )}

        <footer className="site-footer">
          <Link className="wordmark wordmark--footer" href="/">
            <span className="wordmark__symbol" aria-hidden="true">
              w
            </span>
            <span className="wordmark__name">
              workshop<span>os</span>
            </span>
          </Link>
          <p>Made for curious people.</p>
          <span>© {new Date().getFullYear()} WorkshopOS</span>
        </footer>
      </div>
    </main>
  );
}
