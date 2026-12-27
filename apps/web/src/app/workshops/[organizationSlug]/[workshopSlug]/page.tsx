import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SiteHeader } from '@/components/site-header';
import { getPublicWorkshopDetail } from '@/lib/public-api';

type WorkshopPageProps = {
  params: Promise<{ organizationSlug: string; workshopSlug: string }>;
};

function formatUtcDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function formatUtcTime(value: string) {
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(value));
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
        <nav className="flex flex-wrap items-center gap-2.5 py-6 text-[11px] text-[var(--muted)]" aria-label="Breadcrumb">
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
          <header className="border-b border-[var(--line)] pb-12 pt-10 sm:pb-16 sm:pt-14">
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-[#edf1e8] px-3 py-1.5 text-[10px] font-semibold text-[var(--green)]">
                {workshop.category?.name ?? 'Workshop'}
              </span>
              <span className="text-xs text-[var(--muted)]">
                Hosted by {workshop.organization.name}
              </span>
            </div>

            <h1 className="mt-8 max-w-5xl text-[clamp(3rem,7vw,6.75rem)] font-medium leading-[0.96] tracking-[-0.085em]">
              {workshop.title}
            </h1>
            {workshop.summary ? (
              <p className="mt-7 max-w-3xl font-serif text-xl leading-8 text-[var(--muted)] sm:text-2xl sm:leading-9">
                {workshop.summary}
              </p>
            ) : null}

            <div className="mt-8 flex flex-wrap gap-x-7 gap-y-3 text-[11px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-2">
                <span className="size-2 rounded-full border border-[var(--green)]" aria-hidden="true" />
                {upcomingSessions.length > 0 ? 'Upcoming sessions' : 'Schedule to be announced'}
              </span>
              <span>Organized by {workshop.organization.name}</span>
            </div>
          </header>

          <div className="grid items-start gap-14 py-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-20 lg:py-20">
            <div className="min-w-0">
              <section aria-labelledby="about-title">
                <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
                  <span className="h-px w-7 bg-[var(--green)]" />
                  The experience
                </p>
                <h2 id="about-title" className="mt-5 text-4xl font-medium tracking-[-0.07em] sm:text-5xl">
                  About this <em className="font-serif font-normal text-[var(--green)]">workshop.</em>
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
                <h2 id="sessions-title" className="mt-5 text-4xl font-medium tracking-[-0.07em] sm:text-5xl">
                  Upcoming <em className="font-serif font-normal text-[var(--green)]">sessions.</em>
                </h2>

                {upcomingSessions.length > 0 ? (
                  <ol className="mt-8 divide-y divide-[var(--line)] border-y border-[var(--line)]">
                    {upcomingSessions.map((session, index) => (
                      <li className="grid gap-4 py-6 sm:grid-cols-[36px_minmax(0,1fr)_auto] sm:items-start" key={session.id}>
                        <span className="pt-1 font-mono text-[11px] tabular-nums text-[#9ba398]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <h3 className="text-base font-semibold tracking-[-0.03em]">
                            {session.title || 'Workshop session'}
                          </h3>
                          <p className="mt-2 text-sm text-[var(--ink)]">
                            {formatUtcDate(session.startsAt)}
                          </p>
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            {formatUtcTime(session.startsAt)} – {formatUtcTime(session.endsAt)} UTC
                          </p>
                        </div>
                        <span className="w-fit rounded-full bg-[#edf1e8] px-3 py-1.5 text-[10px] font-semibold text-[var(--green)]">
                          Scheduled
                        </span>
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
                    Session times are displayed in UTC because a venue timezone is not available in
                    the public workshop details.
                  </p>
                ) : null}
              </section>
            </div>

            <aside className="lg:sticky lg:top-28">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--white)] p-7 sm:p-8">
                <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--green)]">
                  <span className="h-px w-6 bg-[var(--green)]" />
                  Your next step
                </p>
                <h2 className="mt-6 text-3xl font-medium leading-tight tracking-[-0.065em]">
                  Curiosity starts <em className="font-serif font-normal text-[var(--green)]">here.</em>
                </h2>
                <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
                  Explore the session details and keep this workshop in mind for your next learning
                  experience.
                </p>

                {firstSession ? (
                  <div className="my-7 border-y border-[var(--line)] py-5">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                      Next session
                    </span>
                    <strong className="mt-2 block text-sm font-semibold">
                      {formatUtcDate(firstSession.startsAt)}
                    </strong>
                    <span className="mt-1 block text-xs text-[var(--muted)]">
                      {formatUtcTime(firstSession.startsAt)} UTC
                    </span>
                  </div>
                ) : null}

                <Link
                  className="inline-flex min-h-12 w-full items-center justify-between rounded-xl border border-[var(--line)] px-4 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--green)] hover:bg-[var(--paper)]"
                  href="/#discover"
                >
                  Explore more workshops <span aria-hidden="true">↗</span>
                </Link>
                <p className="mt-4 text-[10px] leading-5 text-[var(--muted)]">
                  Online reservations are planned for a future release.
                </p>
              </div>
            </aside>
          </div>
        </article>

        <section className="mb-12 rounded-[28px] bg-[var(--paper-deep)] px-7 py-12 sm:px-12 sm:py-14">
          <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
            <span className="h-px w-7 bg-[var(--green)]" />
            Keep exploring
          </p>
          <p className="mt-6 text-4xl font-medium tracking-[-0.07em] sm:text-5xl">
            There is always <em className="font-serif font-normal text-[var(--green)]">more to learn.</em>
          </p>
          <Link
            className="mt-7 inline-flex items-center gap-3 text-xs font-bold text-[var(--green)] hover:text-[var(--green-dark)]"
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
          <p className="hidden text-[11px] text-[var(--muted)] sm:block">Made for curious people.</p>
          <span className="text-[10px] text-[var(--muted)]">
            © {new Date().getFullYear()} WorkshopOS
          </span>
        </footer>
      </div>
    </main>
  );
}
