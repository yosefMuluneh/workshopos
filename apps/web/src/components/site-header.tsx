'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';

import { useAuth } from '@/components/auth-provider';
import { cn } from '@/lib/cn';

type SiteHeaderProps = { className?: string };

export function SiteHeader({ className }: SiteHeaderProps = {}) {
  const { user, isLoading } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/90 shadow-[0_4px_24px_rgba(24,37,30,.035)] backdrop-blur-xl',
        className,
      )}
    >
      <div className="mx-auto flex min-h-[72px] max-w-[1480px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <Link
          className="group inline-flex shrink-0 items-center gap-2.5 transition-transform duration-300 hover:scale-[1.02]"
          href="/"
          aria-label="WorkshopOS home"
          onClick={closeMenu}
        >
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--primary)] font-serif text-2xl italic leading-none text-white transition-transform group-hover:-rotate-6">
            w
          </span>
          <span className="text-[17px] font-semibold tracking-[-0.07em] text-[var(--ink)]">
            workshop<span className="font-normal text-[var(--primary)]">os</span>
          </span>
        </Link>

        <nav
          className="hidden min-w-0 items-center gap-3 text-xs font-medium sm:flex sm:gap-6"
          aria-label="Main navigation"
        >
          <Link
            className="text-[var(--muted)] transition-colors hover:text-[var(--primary)]"
            href="/#discover"
          >
            Explore
          </Link>
          <Link
            className="inline-flex min-h-9 items-center rounded-full border border-[var(--border)] px-3.5 text-[11px] font-semibold text-[var(--primary)] transition hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]"
            href={user ? '/workspace' : '/account?next=%2Fworkspace%2Fnew'}
          >
            Host a workshop ↗
          </Link>
          {user ? (
            <Link
              className="text-[var(--muted)] transition-colors hover:text-[var(--primary)]"
              href="/account/reservations"
            >
              Reservations
            </Link>
          ) : null}
          {user ? (
            <Link
              className="text-[var(--muted)] transition-colors hover:text-[var(--primary)]"
              href="/workspace"
            >
              Workspace
            </Link>
          ) : null}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--ink)] sm:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-site-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span>{menuOpen ? 'Close' : 'Menu'}</span>
            <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          </button>
          {isLoading ? (
            <span
              aria-label="Checking account"
              className="hidden h-9 w-20 animate-pulse rounded-lg bg-[var(--surface-muted)] sm:block"
            />
          ) : (
            <Link
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-strong)]"
              href="/account"
            >
              {user ? 'Account' : 'Sign in'}
            </Link>
          )}
        </div>
      </div>

      <nav
        id="mobile-site-navigation"
        hidden={!menuOpen}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            closeMenu();
            menuButtonRef.current?.focus();
          }
        }}
        className={
          (menuOpen ? 'motion-enter ' : '') +
          'border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3 sm:hidden'
        }
        aria-label="Mobile navigation"
      >
        <div className="mx-auto grid max-w-[1480px] gap-1">
          <Link
            onClick={closeMenu}
            className="rounded-lg px-3 py-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            href="/#discover"
          >
            Explore workshops
          </Link>
          <Link
            onClick={closeMenu}
            className="rounded-lg px-3 py-3 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--surface-muted)]"
            href={user ? '/workspace' : '/account?next=%2Fworkspace%2Fnew'}
          >
            Host a workshop ↗
          </Link>
          {user ? (
            <Link
              onClick={closeMenu}
              className="rounded-lg px-3 py-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
              href="/account/reservations"
            >
              My reservations
            </Link>
          ) : null}
          {user ? (
            <Link
              onClick={closeMenu}
              className="rounded-lg px-3 py-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
              href="/workspace"
            >
              Organization workspace
            </Link>
          ) : null}
          <Link
            onClick={closeMenu}
            className="rounded-lg px-3 py-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            href="/account"
          >
            {user ? 'My account' : 'Sign in or create account'}
          </Link>
        </div>
      </nav>
    </header>
  );
}
