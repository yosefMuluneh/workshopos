'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';

export default function WorkshopError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="site-shell">
      <div className="site-container">
        <section className="not-found">
          <p className="eyebrow">
            <span className="eyebrow__line" /> A temporary pause
          </p>
          <h1>
            We couldn’t load this <em>workshop.</em>
          </h1>
          <p>Something interrupted the connection. Your place in the directory is still here.</p>
          <div className="error-actions">
            <Button onClick={reset}>Try again</Button>
            <Link className="button button--secondary button--md" href="/#discover">
              Browse workshops
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
