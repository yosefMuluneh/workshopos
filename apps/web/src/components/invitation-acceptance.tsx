'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { acceptOrganizationInvitationRequestSchema } from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';

export function InvitationAcceptance({ token }: { token: string }) {
  const { user, isLoading, signIn, apiFetch } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [shouldAccept, setShouldAccept] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shouldAccept || !user || isLoading || !token) return;
    let active = true;
    const parsed = acceptOrganizationInvitationRequestSchema.safeParse({ token });
    if (!parsed.success) {
      setError('This invitation link is invalid.');
      setShouldAccept(false);
      return;
    }
    setAccepting(true);
    void apiFetch('/api/backend/organizations/invitations/accept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
    })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            typeof payload === 'object' &&
            payload !== null &&
            'error' in payload &&
            typeof payload.error === 'object' &&
            payload.error !== null &&
            'message' in payload.error &&
            typeof payload.error.message === 'string'
              ? payload.error.message
              : 'This invitation is invalid, expired, or no longer available.';
          throw new Error(message);
        }
        if (active) setAccepted(true);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Invitation could not be accepted.');
      })
      .finally(() => {
        if (active) {
          setAccepting(false);
          setShouldAccept(false);
        }
      });
    return () => {
      active = false;
    };
  }, [apiFetch, isLoading, shouldAccept, token, user]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSigningIn(true);
    try {
      await signIn({ email: email.trim(), password });
      setShouldAccept(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  }

  if (!token)
    return (
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        <h1 className="text-3xl font-semibold">Invitation link unavailable.</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">
          The invitation token is missing from this link.
        </p>
        <Link href="/" className="mt-6 inline-flex text-sm font-semibold text-[var(--primary)]">
          Return home ↗
        </Link>
      </main>
    );

  return (
    <main className="mx-auto max-w-xl px-5 py-16 sm:py-24">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
          Organization invitation
        </p>
        {accepted ? (
          <>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight">You’re in.</h1>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
              Your organization membership is active. Open your workspace to continue.
            </p>
            <Link
              href="/workspace"
              className="mt-7 inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white"
            >
              Open workspace
            </Link>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight">Join your organization.</h1>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
              Sign in with the email address that received this invitation, then accept it to
              activate your membership.
            </p>
            {error ? (
              <p
                role="alert"
                className="mt-5 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]"
              >
                {error}
              </p>
            ) : null}
            {isLoading || accepting ? (
              <div
                role="status"
                className="mt-7 rounded-lg bg-[var(--surface-muted)] p-4 text-sm text-[var(--muted)]"
              >
                {accepting ? 'Accepting invitation…' : 'Checking your account…'}
              </div>
            ) : user ? (
              <div className="mt-7">
                <p className="text-xs text-[var(--muted)]">Signed in as</p>
                <p className="mt-1 font-semibold">{user.email}</p>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setShouldAccept(true);
                  }}
                  className="mt-6 min-h-11 w-full rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)]"
                >
                  Accept invitation
                </button>
              </div>
            ) : (
              <form onSubmit={login} className="mt-7">
                <label className="block text-xs font-semibold">
                  Email address
                  <input
                    className="mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </label>
                <label className="mt-4 block text-xs font-semibold">
                  Password
                  <input
                    className="mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="mt-6 min-h-11 w-full rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50"
                >
                  {signingIn ? 'Signing in…' : 'Sign in and accept invitation'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
