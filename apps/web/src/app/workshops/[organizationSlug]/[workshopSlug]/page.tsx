import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SiteHeader } from '@/components/site-header';
import { ReservationAction } from '@/components/reservation-action';
import { getPublicWorkshopDetail } from '@/lib/public-api';

type WorkshopPageProps = {
  params: Promise<{ organizationSlug: string; workshopSlug: string }>;
};

function formatSessionDate(value: string, timezone: string | null) {
  const date = new Date(value);
  try {
    return new Intl.DateTimeFormat('en', {
      dateStyle: 'full',
      timeZone: timezone ?? 'UTC',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: 'UTC' }).format(date);
  }
}

function formatSessionTime(value: string, timezone: string | null) {
  const date = new Date(value);
  try {
    return new Intl.DateTimeFormat('en', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone ?? 'UTC',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'UTC',
    }).format(date);
  }
}

export async function generateMetadata({ params }: WorkshopPageProps): Promise<Metadata> {
  const { organizationSlug, workshopSlug } = await params;
  const result = await getPublicWorkshopDetail(organizationSlug, workshopSlug);

  if (!result) return { title: 'Workshop not found' };

  const { workshop } = result;
  const description = (
    workshop.summary ??
    workshop.description ??
    'Explore this hands-on workshop.'
  ).slice(0, 160);

  return {
    title: workshop.title,
    description,
    openGraph: {
      title: workshop.title,
      description,
      type: 'website',
    },
  };
}

export default async function WorkshopPage({ params }: WorkshopPageProps) {
  const { organizationSlug, workshopSlug } = await params;
  const result = await getPublicWorkshopDetail(organizationSlug, workshopSlug);

  if (!result) notFound();

  const { workshop } = result;
  const description = workshop.description?.trim() || workshop.summary?.trim();
  const upcomingSessions = workshop.upcomingSessions;
  const firstSession = upcomingSessions[0];

  return (
    <main className="min-h-screen overflow-hidden bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />

      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-12">
        <nav
          className="flex flex-wrap items-center gap-2.5 py-6 text-[11px] text-[var(--muted)]"
          aria-label="Breadcrumb"
        >
          <Link className="transition-colors hover:text-[var(--green)]" href="/">
            Explore
          </Link>
          <span aria-hidden="true">/</span>
          {workshop.category ? (
            <>
              <Link
                className="transition-colors hover:text-[var(--green)]"
                href={'/?category=' + encodeURIComponent(workshop.category.slug) + '#discover'}
              >
                {workshop.category.name}
              </Link>
              <span aria-hidden="true">/</span>
            </>
          ) : null}
          <span className="font-medium text-[var(--ink)]" aria-current="page">
            {workshop.title}
          </span>
        </nav>

        <article>
          <header className="motion-enter grid items-center gap-8 border-b border-[var(--line)] pb-10 pt-5 sm:pb-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
            <div className="py-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-[#e5ecdf] px-3 py-1.5 text-[10px] font-bold text-[var(--green)]">
                  {workshop.category?.name ?? 'Workshop'}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  Hosted by {workshop.organization.name}
                </span>
              </div>
              <h1 className="mt-7 max-w-3xl text-[clamp(3.2rem,6.4vw,6.25rem)] font-medium leading-[0.91] tracking-[-0.09em]">
                {workshop.title}
              </h1>
              {workshop.summary ? (
                <p className="mt-6 max-w-2xl font-serif text-xl leading-8 text-[#737c73] sm:text-2xl">
                  {workshop.summary}
                </p>
              ) : null}
              <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-[11px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-2">
                  <span className="size-2 rounded-full bg-[#8ba27e]" aria-hidden="true" />
                  {upcomingSessions.length > 0
                    ? upcomingSessions.length +
                      ' upcoming session' +
                      (upcomingSessions.length === 1 ? '' : 's')
                    : 'Schedule to be announced'}
                </span>
                <span>Organized by {workshop.organization.name}</span>
              </div>
            </div>

            <div className="motion-card relative isolate flex min-h-[290px] items-center justify-center overflow-hidden rounded-[28px] bg-[radial-gradient(circle_at_65%_20%,#f4dfc4_0,transparent_30%),linear-gradient(145deg,#e8e2d7,#d7e1d2)] p-5 shadow-[0_24px_60px_rgba(58,65,47,.12)] sm:min-h-[370px]">
              <span className="absolute -right-12 -top-16 size-64 rounded-full border border-[#8b765f]/20" />
              <span className="absolute -bottom-24 -left-10 size-72 rounded-full border border-[#8b765f]/20" />
              <span className="absolute left-6 top-6 text-[9px] font-bold uppercase tracking-[0.16em] text-[#786b5c]">
                The joy of making
              </span>
              <svg
                viewBox="0 0 440 320"
                className="motion-float relative z-10 w-full max-w-[440px]"
                fill="none"
                role="img"
                aria-label="Illustration of a handmade pottery vessel"
              >
                <ellipse cx="220" cy="275" rx="132" ry="17" fill="#493b30" opacity=".12" />
                <circle cx="324" cy="84" r="35" fill="#d2b48f" />
                <path
                  d="M143 89 C143 117 112 140 112 195 C112 243 152 265 220 265 C288 265 328 243 328 195 C328 140 297 117 297 89 C261 103 179 103 143 89Z"
                  fill="#a9674c"
                />
                <path
                  d="M143 89 C179 103 261 103 297 89 L289 110 C255 126 185 126 151 110Z"
                  fill="#dfb18a"
                />
                <path
                  d="M128 174 C171 194 269 194 312 174"
                  stroke="#f0d5b8"
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity=".75"
                />
                <path
                  d="M121 215 C169 240 271 240 319 215"
                  stroke="#f0d5b8"
                  strokeWidth="4"
                  strokeLinecap="round"
                  opacity=".5"
                />
                <path
                  d="M92 276 H348"
                  stroke="#786b5c"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity=".55"
                />
                <path
                  d="M93 276 V294 M347 276 V294"
                  stroke="#786b5c"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity=".45"
                />
                <path
                  d="M88 294 H352"
                  stroke="#786b5c"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity=".45"
                />
                <path d="M80 188 C62 168 63 147 78 133 C98 146 100 169 80 188Z" fill="#809276" />
                <path d="M91 176 C97 151 116 140 137 145 C129 166 111 178 91 176Z" fill="#9aaa8d" />
              </svg>
              <span className="absolute bottom-5 right-5 rounded-full bg-[#f8f5ed]/80 px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#5c6658] backdrop-blur-sm">
                Learn by doing
              </span>
            </div>
          </header>

          <div className="grid items-start gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14 lg:py-14">
            <div className="min-w-0">
              <section aria-labelledby="about-title">
                <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
                  <span className="h-px w-7 bg-[var(--green)]" />
                  The experience
                </p>
                <h2
                  id="about-title"
                  className="mt-5 text-4xl font-medium tracking-[-0.07em] sm:text-5xl"
                >
                  About this{' '}
                  <em className="font-serif font-normal text-[var(--green)]">workshop.</em>
                </h2>
                {description ? (
                  <div className="mt-7 max-w-3xl space-y-5 text-sm leading-8 text-[#59645b]">
                    {description.split(/\n{2,}/).map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                ) : (
                  <p className="mt-7 max-w-2xl text-sm leading-7 text-[var(--muted)]">
                    More information about this workshop will be shared by the organizer soon.
                  </p>
                )}
              </section>

              <section className="mt-16 sm:mt-20" aria-labelledby="sessions-title">
                <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
                  <span className="h-px w-7 bg-[var(--green)]" />
                  Make a plan
                </p>
                <h2
                  id="sessions-title"
                  className="mt-5 text-4xl font-medium tracking-[-0.07em] sm:text-5xl"
                >
                  Upcoming <em className="font-serif font-normal text-[var(--green)]">sessions.</em>
                </h2>

                {upcomingSessions.length > 0 ? (
                  <ol className="mt-8 grid gap-3">
                    {upcomingSessions.map((session, index) => (
                      <li
                        className="motion-card grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_8px_28px_rgba(24,37,30,.035)] sm:grid-cols-[42px_minmax(0,1fr)_auto] sm:items-center sm:p-6"
                        key={session.id}
                      >
                        <span className="grid size-10 place-items-center rounded-xl bg-[var(--primary-soft)] font-mono text-[11px] font-semibold tabular-nums text-[var(--primary)]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <h3 className="text-base font-semibold tracking-[-0.03em]">
                            {session.title || 'Workshop session'}
                          </h3>
                          <p className="mt-2 text-sm font-medium text-[var(--ink)]">
                            {formatSessionDate(session.startsAt, session.venue?.timezone ?? null)}
                          </p>
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            {formatSessionTime(session.startsAt, session.venue?.timezone ?? null)} –{' '}
                            {formatSessionTime(session.endsAt, session.venue?.timezone ?? null)}{' '}
                            {session.venue?.timezone ?? 'UTC'}
                          </p>
                          {session.venue ? (
                            <div className="mt-3 text-xs leading-5 text-[var(--muted)]">
                              <p className="font-semibold text-[var(--ink)]">
                                {session.venue.name}
                              </p>
                              {session.venue.address ? <p>{session.venue.address}</p> : null}
                            </div>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                          {(() => {
                            const now = Date.now();
                            const remaining = Math.max(0, session.capacity - session.reservedCount);
                            const opensAt = session.bookingOpensAt
                              ? new Date(session.bookingOpensAt).getTime()
                              : null;
                            const closesAt = session.bookingClosesAt
                              ? new Date(session.bookingClosesAt).getTime()
                              : null;
                            const notYetOpen = opensAt !== null && opensAt > now;
                            const closed = closesAt !== null && closesAt <= now;
                            if (remaining === 0)
                              return (
                                <span className="w-fit rounded-full bg-[var(--danger-surface)] px-3 py-1.5 text-[10px] font-semibold text-[var(--danger)]">
                                  Fully booked
                                </span>
                              );
                            if (notYetOpen)
                              return (
                                <span className="w-fit rounded-full bg-[var(--warning-surface)] px-3 py-1.5 text-[10px] font-semibold text-[var(--warning)]">
                                  Booking opens{' '}
                                  {formatSessionDate(
                                    session.bookingOpensAt!,
                                    session.venue?.timezone ?? null,
                                  )}
                                </span>
                              );
                            if (closed)
                              return (
                                <span className="w-fit rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold text-[var(--muted)]">
                                  Booking closed
                                </span>
                              );
                            return (
                              <>
                                <span className="w-fit rounded-full bg-[#edf1e8] px-3 py-1.5 text-[10px] font-semibold text-[var(--green)]">
                                  {remaining} {remaining === 1 ? 'place' : 'places'} left
                                </span>
                                <ReservationAction sessionId={session.id} maxQuantity={remaining} />
                              </>
                            );
                          })()}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="mt-8 rounded-2xl border border-[var(--line)] bg-[var(--white)] p-7">
                    <h3 className="text-lg font-semibold tracking-[-0.04em]">
                      New dates are on the way.
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                      There are no upcoming sessions published right now. Check back for updates.
                    </p>
                  </div>
                )}
                {upcomingSessions.length > 0 ? (
                  <p className="mt-4 text-[10px] leading-5 text-[var(--muted)]">
                    Times use each venue’s timezone when available; otherwise they are shown in UTC.
                    Availability is refreshed when you reserve.
                  </p>
                ) : null}
              </section>
            </div>

            <aside className="lg:sticky lg:top-28">
              <div className="motion-enter motion-delay-2 rounded-[24px] border border-[#d8dfd3] bg-[radial-gradient(circle_at_100%_0%,#f6f5e9,transparent_42%),#e9eee5] p-7 shadow-[0_18px_45px_rgba(40,65,48,0.08)] sm:p-8">
                <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--green)]">
                  <span className="h-px w-6 bg-[var(--green)]" />
                  Your next step
                </p>
                <h2 className="mt-6 text-3xl font-medium leading-tight tracking-[-0.065em]">
                  Curiosity starts{' '}
                  <em className="font-serif font-normal text-[var(--green)]">here.</em>
                </h2>
                <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
                  Pick a date and time that works for you. Each session below shows its booking
                  window and remaining capacity.
                </p>

                {firstSession ? (
                  <div className="my-7 border-y border-[var(--line)] py-5">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                      Next session
                    </span>
                    <strong className="mt-2 block text-sm font-semibold">
                      {formatSessionDate(
                        firstSession.startsAt,
                        firstSession.venue?.timezone ?? null,
                      )}
                    </strong>
                    <span className="mt-1 block text-xs text-[var(--muted)]">
                      {formatSessionTime(
                        firstSession.startsAt,
                        firstSession.venue?.timezone ?? null,
                      )}{' '}
                      {firstSession.venue?.timezone ?? 'UTC'}
                    </span>
                  </div>
                ) : null}

                <Link
                  className="motion-press inline-flex min-h-12 w-full items-center justify-between rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-white transition hover:bg-[var(--primary-strong)]"
                  href="#sessions-title"
                >
                  Choose an available time <span aria-hidden="true">↓</span>
                </Link>
                <p className="mt-4 text-[10px] leading-5 text-[var(--muted)]">
                  Choose one of the available times to reserve your place. Your reservation is
                  confirmed only after the booking succeeds.
                </p>
              </div>
            </aside>
          </div>
        </article>

        <section className="motion-enter mb-12 overflow-hidden rounded-[28px] bg-[radial-gradient(circle_at_85%_15%,rgba(213,227,162,.22),transparent_28%),#173f2c] px-7 py-10 text-white sm:px-12 sm:py-12">
          <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
            <span className="h-px w-7 bg-[var(--green)]" />
            Keep exploring
          </p>
          <p className="mt-6 text-4xl font-medium tracking-[-0.07em] text-white sm:text-5xl">
            There is always{' '}
            <em className="font-serif font-normal text-[var(--green)]">more to learn.</em>
          </p>
          <Link
            className="mt-7 inline-flex items-center gap-3 text-xs font-bold text-[#d5e3a2] hover:text-white"
            href="/#discover"
          >
            Back to all workshops <span aria-hidden="true">↗</span>
          </Link>
        </section>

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
