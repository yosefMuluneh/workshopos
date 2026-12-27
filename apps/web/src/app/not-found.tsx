import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="site-shell">
      <div className="site-container">
        <header className="site-header">
          <Link className="wordmark" href="/" aria-label="WorkshopOS home">
            <span className="wordmark__symbol" aria-hidden="true">
              w
            </span>
            <span className="wordmark__name">
              workshop<span>os</span>
            </span>
          </Link>
          <Link className="site-nav__link" href="/#discover">
            Explore workshops
          </Link>
        </header>
        <section className="not-found">
          <p className="eyebrow">
            <span className="eyebrow__line" /> A small detour
          </p>
          <p className="not-found__code">404</p>
          <h1>
            This page is <em>off the map.</em>
          </h1>
          <p>The page may have moved, or the workshop may no longer be public.</p>
          <Link className="button button--primary button--md" href="/#discover">
            Back to workshop discovery <span aria-hidden="true">↗</span>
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
