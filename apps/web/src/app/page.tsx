import Link from 'next/link';
import { redirect } from 'next/navigation';

import { SiteHeader } from '@/components/site-header';
import { WorkshopCard } from '@/components/workshop-card';
import { cn } from '@/lib/cn';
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
    <div className="rounded-3xl border border-[var(--line)] bg-[var(--white)] px-6 py-20 text-center sm:px-10">
      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--green)]">
        {hasFilters ? 'Try another direction' : 'A little quiet here'}
      </span>
      <h3 className="mx-auto mt-4 max-w-lg text-3xl font-semibold tracking-[-0.06em] text-[var(--ink)]">
        {hasFilters ? 'No workshops match those filters.' : 'The next chapter is taking shape.'}
      </h3>
      <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[var(--muted)]">
        {hasFilters
          ? 'Try another search or clear your filters to see all available workshops.'
          : 'There are no public workshops to show just yet. Check back soon.'}
      </p>
      {hasFilters ? (
        <Link
          className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--green)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--green-dark)]"
          href="/#discover"
        >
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

  if (workshopsResponse.status === 'fulfilled') result = workshopsResponse.value;
  if (categoriesResponse.status === 'fulfilled') categoriesResult = categoriesResponse.value;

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
    <main className="min-h-screen overflow-hidden bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />

      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-12">
        <section
          className="relative grid min-h-[570px] items-center gap-14 border-b border-[var(--line)] py-20 lg:grid-cols-[minmax(0,1fr)_300px] lg:py-24"
          aria-labelledby="hero-title"
        >
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
              <span className="h-px w-7 bg-[var(--green)]" />
              Learn something real
            </p>
            <h1
              id="hero-title"
              className="mt-8 text-[clamp(3.8rem,8vw,7.5rem)] font-medium leading-[0.91] tracking-[-0.09em]"
            >
              Make room for
              <br />
              <em className="font-serif font-normal text-[var(--green)]">what you want</em>
              <br />
              to learn.
            </h1>
            <p className="mt-8 max-w-xl text-sm leading-7 text-[var(--muted)] sm:text-base sm:leading-8">
              Good things happen when you get hands-on. Find thoughtful workshops, meet people who
              make things, and leave with a new skill.
            </p>
            <a
              className="mt-9 inline-flex min-h-12 items-center gap-4 border-b border-[var(--green)] pb-2 text-sm font-semibold text-[var(--green)] transition-colors hover:text-[var(--green-dark)]"
              href="#discover"
            >
              Find your next workshop <span aria-hidden="true">↓</span>
            </a>
          </div>

          <aside
            className="relative hidden min-h-[330px] border-l border-[#cbd2c4] pl-8 pt-2 lg:block"
            aria-label="WorkshopOS philosophy"
          >
            <span className="absolute -left-px top-0 h-px w-10 bg-[var(--green)]" />
            <p className="text-[10px] font-bold tracking-[0.18em] text-[#879187]">01 / MAKE</p>
            <p className="mt-16 text-4xl font-medium leading-[1.08] tracking-[-0.07em]">
              Less scrolling.
              <br />
              More <em className="font-serif font-normal text-[var(--green)]">doing.</em>
            </p>
            <p className="mt-5 max-w-[220px] text-xs leading-6 text-[var(--muted)]">
              A considered collection of experiences built around learning by doing.
            </p>
            <div className="mt-10 flex items-center gap-3 text-[#8b9589]">
              <span className="grid size-9 place-items-center rounded-full border border-[#b8c2b4] font-serif text-xl italic text-[var(--green)]">
                W
              </span>
              <span className="text-[9px] font-bold leading-4 tracking-[0.12em]">
                WORKSHOP
                <br />
                CULTURE
              </span>
            </div>
          </aside>

          <div className="absolute bottom-6 left-0 right-0 flex justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-[#92998f]">
            <span>Curiosity looks good on you.</span>
            <span className="hidden sm:inline">Discover · Learn · Make</span>
          </div>
        </section>

        <section className="py-20 sm:py-24" id="discover" aria-labelledby="discovery-title">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
                <span className="h-px w-7 bg-[var(--green)]" />
                The good stuff
              </p>
              <h2
                id="discovery-title"
                className="mt-5 text-5xl font-medium leading-none tracking-[-0.08em] sm:text-6xl"
              >
                Find your <em className="font-serif font-normal text-[var(--green)]">next thing.</em>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-6 text-[var(--muted)] sm:text-right">
              Real skills. Shared spaces.
              <br />A reason to get out there.
            </p>
          </div>

          <div className="mt-12 flex flex-col gap-4 border-y border-[var(--line)] py-4 sm:flex-row sm:items-center sm:justify-between">
            <form
              action="/#discover"
              method="get"
              className="flex min-h-12 w-full items-center gap-3 sm:max-w-xl"
              role="search"
            >
              <label className="sr-only" htmlFor="workshop-search">
                Search workshops
              </label>
              <span className="font-serif text-3xl text-[var(--green)]" aria-hidden="true">
                ⌕
              </span>
              <input
                id="workshop-search"
                className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[#92998f] focus:ring-0"
                name="q"
                type="search"
                placeholder="Try pottery, photography, design..."
                defaultValue={query}
                maxLength={120}
              />
              {category ? <input type="hidden" name="category" value={category} /> : null}
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-bold text-[var(--green)] transition hover:bg-[var(--paper-deep)]"
                type="submit"
              >
                Search <span aria-hidden="true">↗</span>
              </button>
            </form>
            <span className="text-[11px] text-[var(--muted)]">
              {pagination
                ? pagination.total + ' ' + (pagination.total === 1 ? 'workshop' : 'workshops')
                : 'Explore workshops'}
            </span>
          </div>

          <nav className="flex gap-2 overflow-x-auto py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Filter by category">
            <Link
              className={cn(
                'inline-flex min-h-9 shrink-0 items-center rounded-full border px-4 text-[11px] font-semibold transition-colors',
                !category
                  ? 'border-[var(--green)] bg-[var(--green)] text-white'
                  : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--green)] hover:text-[var(--green)]',
              )}
              href={directoryHref({ q: query })}
              aria-current={!category ? 'page' : undefined}
            >
              All workshops
            </Link>
            {categories.map((item) => (
              <Link
                className={cn(
                  'inline-flex min-h-9 shrink-0 items-center rounded-full border px-4 text-[11px] font-semibold transition-colors',
                  category === item.slug
                    ? 'border-[var(--green)] bg-[var(--green)] text-white'
                    : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--green)] hover:text-[var(--green)]',
                )}
                href={directoryHref({ q: query, category: item.slug })}
                aria-current={category === item.slug ? 'page' : undefined}
                key={item.slug}
              >
                {item.name}
              </Link>
            ))}
          </nav>

          {unavailable ? (
            <div className="rounded-2xl border border-[#e4d8c8] bg-[#faf5ee] px-6 py-16 text-center" role="alert">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8a6045]">
                Connection issue
              </p>
              <h3 className="mt-4 text-2xl font-semibold tracking-[-0.05em]">
                We can’t reach the workshop directory.
              </h3>
              <p className="mt-3 text-sm text-[var(--muted)]">
                Please check back in a moment. The rest of WorkshopOS is still here for you.
              </p>
            </div>
          ) : result && result.workshops.length > 0 ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {result.workshops.map((workshop, index) => (
                  <WorkshopCard workshop={workshop} index={index} key={workshop.id} />
                ))}
              </div>

              <div className="mt-7 flex flex-col gap-4 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[var(--muted)]">
                  Showing <strong className="text-[var(--ink)]">{firstResult}–{lastResult}</strong>{' '}
                  of <strong className="text-[var(--ink)]">{pagination?.total}</strong>
                </p>
                <div className="flex items-center justify-between gap-5 text-xs font-semibold sm:justify-end">
                  {page > 1 ? (
                    <Link
                      className="text-[var(--green)] hover:text-[var(--green-dark)]"
                      href={directoryHref({ q: query, category, page: page - 1 })}
                    >
                      ← Previous
                    </Link>
                  ) : (
                    <span className="text-[#aeb4aa]">← Previous</span>
                  )}
                  <span className="tabular-nums text-[var(--ink)]">
                    {page} <span className="text-[var(--muted)]">/</span>{' '}
                    {pagination?.totalPages || 1}
                  </span>
                  {pagination && page < pagination.totalPages ? (
                    <Link
                      className="text-[var(--green)] hover:text-[var(--green-dark)]"
                      href={directoryHref({ q: query, category, page: page + 1 })}
                    >
                      Next →
                    </Link>
                  ) : (
                    <span className="text-[#aeb4aa]">Next →</span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <EmptyDirectory query={query} category={category} />
          )}
        </section>

        <section className="mb-12 rounded-[28px] bg-[var(--paper-deep)] px-7 py-14 sm:px-12 sm:py-16" id="how-it-works">
          <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
            <span className="h-px w-7 bg-[var(--green)]" />
            A different kind of screen time
          </p>
          <p className="mt-6 text-4xl font-medium leading-[1.05] tracking-[-0.07em] sm:text-6xl">
            Show up curious.
            <br />
            <em className="font-serif font-normal text-[var(--green)]">Leave with something.</em>
          </p>
          <Link
            className="mt-8 inline-flex items-center gap-3 text-xs font-bold text-[var(--green)] hover:text-[var(--green-dark)]"
            href="#discover"
          >
            Explore workshops <span aria-hidden="true">↗</span>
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
