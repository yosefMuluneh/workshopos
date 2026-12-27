'use client';

import Link from 'next/link';

import { useAuth } from '@/components/auth-provider';
import { cn } from '@/lib/cn';

type SiteHeaderProps = { className?: string };

export function SiteHeader({ className }: SiteHeaderProps = {}) {
  const { user, isLoading } = useAuth();

  return (
    <header
      className={cn(
        'sticky top-0 z-40 flex h-[76px] items-center justify-between border-b border-[var(--line)] bg-[var(--paper)]/95 px-5 backdrop-blur-md sm:px-8 lg:px-12',
        className,
      )}
    >
      <Link className="group inline-flex items-center gap-2.5" href="/" aria-label="WorkshopOS home">
        <span className="grid size-9 place-items-center rounded-xl bg-[var(--green)] font-serif text-2xl italic leading-none text-white transition-transform group-hover:-rotate-6">
          w
        </span>
        <span className="text-[17px] font-semibold tracking-[-0.07em] text-[var(--ink)]">
          workshop<span className="font-normal text-[var(--green)]">os</span>
        </span>
      </Link>

      <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
        <Link
          className="text-sm text-[var(--muted)] transition-colors hover:text-[var(--green)]"
          href="/#discover"
        >
          Explore
        </Link>
        <Link
          className="text-sm text-[var(--muted)] transition-colors hover:text-[var(--green)]"
          href="/#how-it-works"
        >
          How it works
        </Link>
      </nav>

      <div className="flex items-center gap-3">
        {isLoading ? (
          <span
            aria-label="Checking account"
            className="h-10 w-24 animate-pulse rounded-full bg-[var(--paper-deep)]"
          />
        ) : (
          <Link
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[var(--green)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--green-dark)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--green)]"
            href="/account"
          >
            {user ? 'My account' : 'Sign in'}
            <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>
    </header>
  );
}
