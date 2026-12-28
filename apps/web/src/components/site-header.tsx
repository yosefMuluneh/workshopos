'use client';

import Link from 'next/link';

import { useAuth } from '@/components/auth-provider';
import { cn } from '@/lib/cn';

type SiteHeaderProps = { className?: string };

export function SiteHeader({ className }: SiteHeaderProps = {}) {
  const { user, isLoading } = useAuth();

  return (
    <header className={cn('sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl', className)}>
      <div className="mx-auto flex min-h-[72px] max-w-[1480px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <Link className="group inline-flex shrink-0 items-center gap-2.5" href="/" aria-label="WorkshopOS home">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--primary)] font-serif text-2xl italic leading-none text-white transition-transform group-hover:-rotate-6">w</span>
          <span className="text-[17px] font-semibold tracking-[-0.07em] text-[var(--ink)]">workshop<span className="font-normal text-[var(--primary)]">os</span></span>
        </Link>

        <nav className="flex min-w-0 items-center gap-3 text-xs font-medium sm:gap-6" aria-label="Main navigation">
          <Link className="text-[var(--muted)] transition-colors hover:text-[var(--primary)]" href="/#discover">Explore</Link>
          {user ? <Link className="text-[var(--muted)] transition-colors hover:text-[var(--primary)]" href="/account/reservations">Reservations</Link> : null}
          {user ? <Link className="text-[var(--muted)] transition-colors hover:text-[var(--primary)]" href="/workspace"><span className="hidden sm:inline">Workspace</span><span className="sm:hidden">Manage</span></Link> : null}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {isLoading ? <span aria-label="Checking account" className="h-9 w-20 animate-pulse rounded-lg bg-[var(--surface-muted)]" /> : (
            <Link className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-strong)]" href={user ? '/account' : '/account'}>
              {user ? 'Account' : 'Sign in'}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
