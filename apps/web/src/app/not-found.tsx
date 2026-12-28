import Link from 'next/link';

import { SiteHeader } from '@/components/site-header';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[var(--paper)] px-5 text-[var(--ink)] sm:px-8">
      <SiteHeader />
      <div className="mx-auto flex min-h-[68svh] max-w-[1120px] flex-col items-start justify-center py-16">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--green)]">
          A small detour
        </p>
        <p className="mt-8 font-serif text-[clamp(5rem,14vw,9rem)] leading-[0.8] tracking-[-0.1em] text-[#c6cec0]">
          404
        </p>
        <h1 className="mt-8 text-4xl font-medium tracking-[-0.075em] sm:text-6xl">
          This page is <em className="font-serif font-normal text-[var(--green)]">off the map.</em>
        </h1>
        <p className="mt-5 max-w-lg text-sm leading-7 text-[var(--muted)]">
          The page may have moved, or the workshop may no longer be public.
        </p>
        <Link
          className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-full bg-[var(--green)] px-6 text-xs font-semibold text-white transition hover:bg-[var(--green-dark)]"
          href="/#discover"
        >
          Back to workshop discovery <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </main>
  );
}
