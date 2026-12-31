'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { SiteHeader } from '@/components/site-header';

export default function WorkshopError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen bg-[var(--paper)] px-5 text-[var(--ink)] sm:px-8">
      <SiteHeader />
      <section className="mx-auto flex min-h-[65svh] max-w-[900px] flex-col items-start justify-center py-16">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--green)]">
          A temporary pause
        </p>
        <h1 className="mt-6 max-w-3xl text-4xl font-medium leading-tight tracking-[-0.075em] sm:text-6xl">
          We couldn’t load this{' '}
          <em className="font-serif font-normal text-[var(--green)]">workshop.</em>
        </h1>
        <p className="mt-5 max-w-lg text-sm leading-7 text-[var(--muted)]">
          Something interrupted the connection. Your place in the directory is still here.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={reset}>Try again</Button>
          <Link
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--line)] px-5 text-xs font-semibold transition hover:border-[var(--green)]"
            href="/#discover"
          >
            Browse workshops
          </Link>
        </div>
      </section>
    </main>
  );
}
