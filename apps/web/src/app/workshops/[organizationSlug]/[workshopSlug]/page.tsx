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

  return (
    <main className="site-shell">
      <div className="site-container">
        <SiteHeader />

        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Explore</Link>
          <span aria-hidden="true">/</span>
          {workshop.category ? (
            <>
              <Link href={'/?category=' + encodeURIComponent(workshop.category.slug) + '#discover'}>
                {workshop.category.name}
              </Link>
              <span aria-hidden="true">/</span>
            </>
          ) : null}
          <span aria-current="page">{workshop.title}</span>
        </nav>

        <article className="workshop-detail">
          <header className="workshop-detail__header">
            <div className="workshop-detail__eyebrow">
              {workshop.category ? (
                <span className="category-tag">{workshop.category.name}</span>
              ) : (
                <span className="category-tag category-tag--muted">Workshop</span>
              )}
              <span className="workshop-detail__organizer">
                Hosted by {workshop.organization.name}
              </span>
            </div>

            <h1>{workshop.title}</h1>
            {workshop.summary ? (
              <p className="workshop-detail__summary">{workshop.summary}</p>
            ) : null}

            <div className="workshop-detail__meta">
              <span>
                <span className="meta-dot" aria-hidden="true" />
                {upcomingSessions.length > 0 ? 'Upcoming sessions' : 'Schedule to be announced'}
              </span>
              <span>By {workshop.organization.name}</span>
            </div>
          </header>

          <div className="workshop-detail__layout">
            <div className="workshop-detail__main">
              <section className="detail-section" aria-labelledby="about-title">
                <p className="eyebrow">
                  <span className="eyebrow__line" /> The experience
                </p>
                <h2 id="about-title">
                  About this <em>workshop.</em>
                </h2>
                {description ? (
                  <div className="detail-copy">
                    {description.split(/\n{2,}/).map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                ) : (
                  <p className="detail-copy detail-copy--muted">
                    More information about this workshop will be shared by the organizer soon.
                  </p>
                )}
              </section>

              <section
                className="detail-section detail-section--sessions"
                aria-labelledby="sessions-title"
              >
                <p className="eyebrow">
                  <span className="eyebrow__line" /> Make a plan
                </p>
                <h2 id="sessions-title">
                  Upcoming <em>sessions.</em>
                </h2>
                {upcomingSessions.length > 0 ? (
                  <ol className="session-list">
                    {upcomingSessions.map((session, index) => (
                      <li className="session-item" key={session.id}>
                        <span className="session-item__number">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="session-item__content">
                          <h3>{session.title || 'Workshop session'}</h3>
                          <p>{formatUtcDate(session.startsAt)}</p>
                          <span>
                            {formatUtcTime(session.startsAt)} – {formatUtcTime(session.endsAt)} UTC
                          </span>
                        </div>
                        <span className="session-item__status">Scheduled</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="detail-empty">
                    <h3>New dates are on the way.</h3>
                    <p>
                      There are no upcoming sessions published right now. Check back for updates.
                    </p>
                  </div>
                )}
                {upcomingSessions.length > 0 ? (
                  <p className="detail-timezone-note">Session times are displayed in UTC.</p>
                ) : null}
              </section>
            </div>

            <aside className="workshop-detail__aside">
              <div className="detail-aside-card">
                <p className="eyebrow">
                  <span className="eyebrow__line" /> Your next step
                </p>
                <h2>
                  Curiosity starts <em>here.</em>
                </h2>
                <p>
                  Explore the session details and keep this workshop in mind for your next learning
                  experience.
                </p>
                {upcomingSessions.length > 0 ? (
                  <div className="detail-aside-card__next">
                    <span>Next session</span>
                    <strong>{formatUtcDate(upcomingSessions[0]!.startsAt)}</strong>
                    <small>{formatUtcTime(upcomingSessions[0]!.startsAt)} UTC</small>
                  </div>
                ) : null}
                <Link
                  className="button button--secondary button--md detail-aside-card__button"
                  href="/#discover"
                >
                  Explore more workshops <span aria-hidden="true">↗</span>
                </Link>
                <p className="detail-aside-card__note">
                  Online reservations are planned for a future release.
                </p>
              </div>
            </aside>
          </div>
        </article>

        <section className="closing-note closing-note--detail">
          <p className="eyebrow">
            <span className="eyebrow__line" /> Keep exploring
          </p>
          <p>
            There is always <em>more to learn.</em>
          </p>
          <Link className="closing-note__link" href="/#discover">
            Back to all workshops <span aria-hidden="true">↗</span>
          </Link>
        </section>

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
