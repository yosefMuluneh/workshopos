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

      <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-14">
        <section
          className="motion-enter relative grid items-center gap-10 border-b border-[var(--line)] py-10 sm:py-14 lg:min-h-[590px] lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:py-16"
          aria-labelledby="hero-title"
        >
          <div className="motion-enter motion-delay-1 relative z-10 py-5 lg:py-10">
            <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
              <span className="h-px w-7 bg-[var(--green)]" />
              Make time for what moves you
            </p>
            <h1
              id="hero-title"
              className="text-balance mt-7 max-w-[760px] text-[clamp(3.5rem,7.2vw,7rem)] font-medium leading-[0.9] tracking-[-0.095em]"
            >
              Less watching.
              <br />
              More <em className="font-serif font-normal text-[var(--green)]">making.</em>
              <br />
              More you.
            </h1>
            <p className="mt-7 max-w-[490px] text-sm leading-7 text-[var(--muted)] sm:text-base sm:leading-8">
              Find a workshop that gets you out of your routine. Learn with your hands, meet your
              people, and make something you are proud to take home.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                className="motion-press motion-sheen inline-flex min-h-12 items-center justify-center gap-4 rounded-full bg-[var(--green)] px-6 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(40,92,69,0.16)] transition hover:-translate-y-0.5 hover:bg-[var(--green-dark)]"
                href="#discover"
              >
                Find your workshop <span aria-hidden="true">↗</span>
              </a>
              <span className="text-[11px] text-[var(--muted)]">
                A good day starts with trying.
              </span>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[var(--line)] pt-5 text-[10px] font-semibold uppercase tracking-[0.13em] text-[var(--muted)]">
              <span className="inline-flex items-center gap-2">
                <span className="size-2 rounded-full bg-[#9aaf88]" /> Real people
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-2 rounded-full bg-[#c68d69]" /> Practical skills
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-2 rounded-full bg-[#d1b95e]" /> New experiences
              </span>
            </div>
          </div>

          <div className="motion-enter motion-delay-2 relative mx-auto w-full max-w-[590px] lg:ml-auto">
            <div className="motion-card relative overflow-hidden rounded-[30px] border border-white/70 bg-[radial-gradient(circle_at_75%_20%,#f4e8d2_0,transparent_30%),linear-gradient(145deg,#e5e9dc,#d8e1d3)] p-5 shadow-[0_28px_70px_rgba(40,65,48,.12)] sm:p-7">
              <div className="motion-orbit absolute -right-20 -top-20 size-72 rounded-full border border-[#667d68]/20" />
              <div className="absolute -right-8 -top-8 size-48 rounded-full border border-[#667d68]/20" />
              <div className="relative flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.16em] text-[#526858]">
                <span>Workshop culture</span>
                <span>01 / 03</span>
              </div>
              <div className="relative mt-5 flex min-h-[300px] items-center justify-center overflow-hidden rounded-[22px] bg-[#d4d8c8] sm:min-h-[370px]">
                <span className="absolute left-6 top-6 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#526858]">
                  Make something real
                </span>
                <svg
                  viewBox="0 0 500 380"
                  className="motion-float h-full w-full max-h-[390px]"
                  fill="none"
                  role="img"
                  aria-label="Illustration of a handmade clay vessel on a studio table"
                >
                  <ellipse cx="252" cy="320" rx="160" ry="21" fill="#334c3c" opacity=".12" />
                  <circle cx="372" cy="98" r="47" fill="#e9c99b" />
                  <path
                    d="M120 283 C138 254 146 225 148 193 C150 164 136 136 130 110 C154 122 184 125 209 115 C232 105 249 83 259 60 C269 91 287 111 314 120 C340 129 363 123 384 109 C372 150 353 179 355 210 C357 240 371 265 390 283Z"
                    fill="#789078"
                    opacity=".3"
                  />
                  <path
                    d="M194 106 C194 137 160 158 160 219 C160 271 193 296 251 296 C309 296 342 271 342 219 C342 158 308 137 308 106 C277 121 225 121 194 106Z"
                    fill="#a85f43"
                  />
                  <path
                    d="M194 106 C225 121 277 121 308 106 L301 127 C272 142 230 142 201 127Z"
                    fill="#d9a27a"
                  />
                  <path
                    d="M180 190 C215 207 287 207 322 190"
                    stroke="#e9c6a4"
                    strokeWidth="7"
                    strokeLinecap="round"
                    opacity=".8"
                  />
                  <path
                    d="M171 232 C214 253 288 253 331 232"
                    stroke="#e9c6a4"
                    strokeWidth="5"
                    strokeLinecap="round"
                    opacity=".55"
                  />
                  <path
                    d="M120 299 H382"
                    stroke="#526858"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity=".55"
                  />
                  <path
                    d="M109 299 V322 M394 299 V322"
                    stroke="#526858"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity=".4"
                  />
                  <path
                    d="M108 322 H395"
                    stroke="#526858"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity=".4"
                  />
                  <path
                    d="M102 202 C78 184 73 162 83 144 C108 151 120 176 102 202Z"
                    fill="#718c70"
                  />
                  <path
                    d="M112 187 C114 160 131 145 155 144 C154 169 137 187 112 187Z"
                    fill="#8ba085"
                  />
                  <path
                    d="M92 210 C115 201 133 204 146 220"
                    stroke="#526858"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute bottom-5 right-5 rounded-full bg-[#f7f7f2]/80 px-4 py-2 text-[10px] font-semibold text-[#344c3c] backdrop-blur-sm">
                  Made by hand. Made by you.
                </span>
              </div>
              <div className="relative flex items-end justify-between gap-4 pt-5">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#46574a]">
                    Your next chapter
                  </p>
                  <p className="mt-1 font-serif text-2xl italic text-[#263b2e] sm:text-3xl">
                    Starts with a little curiosity.
                  </p>
                </div>
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-full border border-[#8b9b89] text-lg text-[#365642]"
                  aria-hidden="true"
                >
                  ↗
                </span>
              </div>
            </div>
            <span className="absolute -bottom-4 -left-4 hidden rounded-full border border-[var(--line)] bg-[var(--white)] px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--green)] shadow-sm sm:block">
              Discover · Learn · Make
            </span>
          </div>
        </section>

        <section className="py-14 sm:py-16" id="discover" aria-labelledby="discovery-title">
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
                Find your{' '}
                <em className="font-serif font-normal text-[var(--green)]">next thing.</em>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-6 text-[var(--muted)] sm:text-right">
              Real skills. Shared spaces.
              <br />A reason to get out there.
            </p>
          </div>

          <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-[var(--line)] bg-[var(--white)] px-5 py-2 sm:flex-row sm:items-center sm:justify-between">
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

          <nav
            className="flex gap-2 overflow-x-auto py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Filter by category"
          >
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
            <div
              className="rounded-2xl border border-[#e4d8c8] bg-[#faf5ee] px-6 py-16 text-center"
              role="alert"
            >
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
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {result.workshops.map((workshop, index) => (
                  <WorkshopCard workshop={workshop} index={index} key={workshop.id} />
                ))}
              </div>

              <div className="mt-7 flex flex-col gap-4 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[var(--muted)]">
                  Showing{' '}
                  <strong className="text-[var(--ink)]">
                    {firstResult}–{lastResult}
                  </strong>{' '}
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

        <section
          className="motion-enter mb-8 overflow-hidden rounded-[30px] bg-[radial-gradient(circle_at_90%_5%,rgba(213,227,162,.2),transparent_28%),linear-gradient(135deg,#183f2d,#24583f)] px-7 py-12 text-white shadow-[0_26px_70px_rgba(23,63,44,.16)] sm:px-12 sm:py-14"
          id="how-it-works"
        >
          <div className="grid gap-10 lg:grid-cols-[.9fr_1.1fr] lg:items-end">
            <div>
              <p className="inline-flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#d5e3a2]">
                <span className="h-px w-7 bg-[#d5e3a2]" />A different kind of screen time
              </p>
              <h2 className="mt-6 text-balance text-4xl font-medium leading-[1.02] tracking-[-0.075em] sm:text-6xl">
                Show up curious.
                <br />
                <em className="font-serif font-normal text-[#d5e3a2]">Leave with something.</em>
              </h2>
              <p className="mt-5 max-w-md text-sm leading-7 text-white/70">
                A few thoughtful steps take you from browsing to making something real.
              </p>
              <Link
                className="motion-press mt-8 inline-flex min-h-11 items-center gap-4 rounded-full bg-[#d5e3a2] px-5 text-xs font-bold text-[#183f2d] transition hover:bg-white"
                href="#discover"
              >
                Find your next workshop <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <article className="rounded-2xl border border-white/15 bg-white/[.07] p-5 backdrop-blur-sm">
                <span className="font-mono text-[10px] text-[#d5e3a2]">01 / DISCOVER</span>
                <h3 className="mt-7 text-lg font-semibold tracking-[-.04em]">Find your thing.</h3>
                <p className="mt-2 text-xs leading-5 text-white/65">
                  Explore real workshops from independent studios and organizers.
                </p>
              </article>
              <article className="rounded-2xl border border-white/15 bg-white/[.07] p-5 backdrop-blur-sm">
                <span className="font-mono text-[10px] text-[#d5e3a2]">02 / CHOOSE</span>
                <h3 className="mt-7 text-lg font-semibold tracking-[-.04em]">Pick your time.</h3>
                <p className="mt-2 text-xs leading-5 text-white/65">
                  Compare upcoming sessions and reserve an available place.
                </p>
              </article>
              <article className="rounded-2xl border border-white/15 bg-white/[.07] p-5 backdrop-blur-sm">
                <span className="font-mono text-[10px] text-[#d5e3a2]">03 / MAKE</span>
                <h3 className="mt-7 text-lg font-semibold tracking-[-.04em]">Make it yours.</h3>
                <p className="mt-2 text-xs leading-5 text-white/65">
                  Keep every booking together in your personal account.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="motion-enter mb-12 grid gap-6 overflow-hidden rounded-[28px] border border-[var(--border)] bg-[var(--surface)] p-7 shadow-[0_12px_38px_rgba(24,37,30,.045)] sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.17em] text-[var(--primary)]">
              For studios and makers
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-.065em] sm:text-4xl">
              Have something worth sharing?
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
              Create your own workspace, publish multiple workshops, schedule sessions, and manage
              every reservation from one calm place.
            </p>
          </div>
          <Link
            href="/account?next=%2Fworkspace%2Fnew"
            className="motion-press motion-sheen inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-[var(--primary)] px-6 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--primary-strong)]"
          >
            Start hosting <span aria-hidden="true">↗</span>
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
