import Link from 'next/link';
import { redirect } from 'next/navigation';

import { SiteHeader } from '@/components/site-header';
import { WorkshopCard } from '@/components/workshop-card';
import { getPublicWorkshopCategories, getPublicWorkshops } from '@/lib/public-api';

type HomePageProps = {
  searchParams: Promise<{
    q?: string | undefined;
    category?: string | undefined;
    page?: string;
  }>;
};

function directoryHref(values: {
  q?: string | undefined;
  category?: string | undefined;
  page?: number | undefined;
}) {
  const params = new URLSearchParams();
  if (values.q) params.set('q', values.q);
  if (values.category) params.set('category', values.category);
  if (values.page && values.page > 1) params.set('page', String(values.page));
  const query = params.toString();
  return (query ? '/?' + query : '/') + '#discover';
}

function EmptyDirectory({
  query,
  category,
}: {
  query?: string | undefined;
  category?: string | undefined;
}) {
  const hasFilters = Boolean(query || category);
  return (
    <div className="directory-state">
      <span className="directory-state__eyebrow">A little quiet here</span>
      <h3>
        {hasFilters ? 'No workshops match those filters.' : 'The next chapter is taking shape.'}
      </h3>
      <p>
        {hasFilters
          ? 'Try another search or clear your filters to see all available workshops.'
          : 'There are no public workshops to show just yet. Check back soon.'}
      </p>
      {hasFilters ? (
        <Link className="text-link" href="/#discover">
          Clear filters <span aria-hidden="true">↗</span>
        </Link>
      ) : null}
    </div>
  );
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const query = params.q?.trim() || undefined;
  const category = params.category || undefined;
  const requestedPage = Number(params.page || 1);
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1_000_000
      ? requestedPage
      : 1;

  let result: Awaited<ReturnType<typeof getPublicWorkshops>> | null = null;
  let categoriesResult: Awaited<ReturnType<typeof getPublicWorkshopCategories>> | null = null;

  const [workshopsResponse, categoriesResponse] = await Promise.allSettled([
    getPublicWorkshops({ q: query, category, page }),
    getPublicWorkshopCategories(),
  ]);

  if (workshopsResponse.status === 'fulfilled') {
    result = workshopsResponse.value;
  }

  if (categoriesResponse.status === 'fulfilled') {
    categoriesResult = categoriesResponse.value;
  }

  const unavailable = workshopsResponse.status === 'rejected';

  if (result && page > Math.max(result.pagination.totalPages, 1)) {
    const lastPage = result.pagination.totalPages || undefined;
    redirect(directoryHref({ q: query, category, page: lastPage }));
  }

  const categories = categoriesResult?.categories ?? [];

  const pagination = result?.pagination;
  const firstResult =
    pagination && pagination.total > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const lastResult = pagination
    ? Math.min(pagination.page * pagination.pageSize, pagination.total)
    : 0;

  return (
    <main className="site-shell">
      <div className="site-container">
        <SiteHeader />

        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__content">
            <p className="eyebrow">
              <span className="eyebrow__line" /> Learn something real
            </p>
            <h1 id="hero-title">
              Make room for
              <br />
              <em>what you want</em>
              <br />
              to learn.
            </h1>
            <p className="hero__copy">
              Good things happen when you get hands-on. Find thoughtful workshops, meet people who
              make things, and leave with a new skill.
            </p>
            <a className="hero__link" href="#discover">
              Find your next workshop <span aria-hidden="true">↓</span>
            </a>
          </div>

          <aside className="hero-note" aria-label="WorkshopOS philosophy">
            <div className="hero-note__rule" />
            <p className="hero-note__number">01 / MAKE</p>
            <p className="hero-note__quote">
              Less scrolling.
              <br />
              More <span>doing.</span>
            </p>
            <p className="hero-note__caption">
              A considered collection of experiences built around learning by doing.
            </p>
            <div className="hero-note__stamp" aria-hidden="true">
              <span>W</span>
              <small>
                WORKSHOP
                <br />
                CULTURE
              </small>
            </div>
          </aside>
          <div className="hero__footnote">
            <span>Curiosity looks good on you.</span>
            <span>DISCOVER · LEARN · MAKE</span>
          </div>
        </section>

        <section className="discovery" id="discover" aria-labelledby="discovery-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">
                <span className="eyebrow__line" /> The good stuff
              </p>
              <h2 id="discovery-title">
                Find your <em>next thing.</em>
              </h2>
            </div>
            <p className="section-heading__aside">
              Real skills. Shared spaces.
              <br />A reason to get out there.
            </p>
          </div>

          <div className="directory-toolbar">
            <form action="/#discover" method="get" className="search-form" role="search">
              <label className="sr-only" htmlFor="workshop-search">
                Search workshops
              </label>
              <span className="search-form__icon" aria-hidden="true">
                ⌕
              </span>
              <input
                id="workshop-search"
                name="q"
                type="search"
                placeholder="Try pottery, photography, design..."
                defaultValue={query}
                maxLength={120}
              />
              {category ? <input type="hidden" name="category" value={category} /> : null}
              <button type="submit">
                Search <span aria-hidden="true">↗</span>
              </button>
            </form>
            <span className="directory-toolbar__count">
              {pagination
                ? pagination.total + ' ' + (pagination.total === 1 ? 'workshop' : 'workshops')
                : 'Explore workshops'}
            </span>
          </div>

          <nav className="category-row" aria-label="Filter by category">
            <Link
              className={'category-filter' + (!category ? ' category-filter--active' : '')}
              href={directoryHref({ q: query })}
              aria-current={!category ? 'page' : undefined}
            >
              All workshops
            </Link>
            {categories.map((item) => (
              <Link
                className={
                  'category-filter' + (category === item.slug ? ' category-filter--active' : '')
                }
                href={directoryHref({ q: query, category: item.slug })}
                aria-current={category === item.slug ? 'page' : undefined}
                key={item.slug}
              >
                {item.name}
              </Link>
            ))}
          </nav>

          {unavailable ? (
            <div className="directory-state directory-state--error" role="alert">
              <span className="directory-state__eyebrow">Connection issue</span>
              <h3>We can’t reach the workshop directory.</h3>
              <p>Please check back in a moment. The rest of WorkshopOS is still here for you.</p>
            </div>
          ) : result && result.workshops.length > 0 ? (
            <>
              <div className="workshop-grid">
                {result.workshops.map((workshop, index) => (
                  <WorkshopCard workshop={workshop} index={index} key={workshop.id} />
                ))}
              </div>

              <div className="pagination">
                <p className="pagination__summary">
                  Showing{' '}
                  <strong>
                    {firstResult}–{lastResult}
                  </strong>{' '}
                  of <strong>{pagination?.total}</strong>
                </p>
                <div className="pagination__actions">
                  {page > 1 ? (
                    <Link
                      className="pagination__link"
                      href={directoryHref({ q: query, category, page: page - 1 })}
                    >
                      <span aria-hidden="true">←</span> Previous
                    </Link>
                  ) : (
                    <span className="pagination__link pagination__link--disabled">← Previous</span>
                  )}
                  <span className="pagination__page">
                    {page} <span>/</span> {pagination?.totalPages || 1}
                  </span>
                  {pagination && page < pagination.totalPages ? (
                    <Link
                      className="pagination__link"
                      href={directoryHref({ q: query, category, page: page + 1 })}
                    >
                      Next <span aria-hidden="true">→</span>
                    </Link>
                  ) : (
                    <span className="pagination__link pagination__link--disabled">Next →</span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <EmptyDirectory query={query} category={category} />
          )}
        </section>

        <section className="closing-note" id="how-it-works">
          <p className="eyebrow">
            <span className="eyebrow__line" /> A different kind of screen time
          </p>
          <p>
            Show up curious.
            <br />
            <em>Leave with something.</em>
          </p>
          <Link className="closing-note__link" href="#discover">
            Explore workshops <span aria-hidden="true">↗</span>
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
