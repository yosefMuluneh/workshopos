'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';

export default function AccountError({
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
            Your account is <em>taking a moment.</em>
          </h1>
          <p>We couldn’t load this account view. Your information has not been changed.</p>
          <div className="error-actions">
            <Button onClick={reset}>Try again</Button>
            <Link className="button button--secondary button--md" href="/">
              Back to discovery
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
