import Link from 'next/link';

import { cn } from '@/lib/cn';

type SiteHeaderProps = { className?: string };

export function SiteHeader({ className }: SiteHeaderProps = {}) {
  return (
    <header className={cn("site-header", className)}>
      <Link className="wordmark" href="/" aria-label="WorkshopOS home">
        <span className="wordmark__symbol" aria-hidden="true">
          w
        </span>
        <span className="wordmark__name">
          workshop<span>os</span>
        </span>
      </Link>

      <nav className="site-nav" aria-label="Main navigation">
        <Link className="site-nav__link site-nav__link--active" href="/#discover">
          Explore
        </Link>
        <Link className="site-nav__link" href="/#how-it-works">
          How it works
        </Link>
      </nav>

      <div className="site-header__actions">
        <Link className="site-nav__link site-nav__account" href="/account">
          Sign in
        </Link>
        <Link className="button button--primary button--sm site-header__cta" href="/account">
          Your account <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </header>
  );
}
