'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { authSessionResponseSchema, type PublicUser } from '@workshopos/contracts';

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'
).replace(/\/$/, '');

type Credentials = { email: string; password: string };
type Registration = Credentials & { displayName: string };

type AuthContextValue = {
  user: PublicUser | null;
  isLoading: boolean;
  signIn: (credentials: Credentials) => Promise<void>;
  register: (input: Registration) => Promise<void>;
  signOut: () => Promise<void>;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readCsrfCookie() {
  if (typeof document === 'undefined') return null;
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith('workshopos_csrf='));
  return cookie ? decodeURIComponent(cookie.slice('workshopos_csrf='.length)) : null;
}

async function parseSession(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  const parsed = authSessionResponseSchema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    const message =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof payload.error === 'object' &&
      payload.error !== null &&
      'message' in payload.error &&
      typeof payload.error.message === 'string'
        ? payload.error.message
        : 'We could not complete that request. Please try again.';
    throw new Error(message);
  }
  return parsed.data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = useCallback((session: {
    user: PublicUser;
    accessToken: string;
  }) => {
    setUser(session.user);
    setAccessToken(session.accessToken);
  }, []);

  const refreshAccessToken = useCallback(async () => {
    const csrfToken = readCsrfCookie();
    if (!csrfToken) {
      setUser(null);
      setAccessToken(null);
      return null;
    }

    try {
      const response = await fetch(API_BASE_URL + '/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': csrfToken },
      });
      const session = await parseSession(response);
      applySession(session);
      return session.accessToken;
    } catch {
      setUser(null);
      setAccessToken(null);
      return null;
    }
  }, [applySession]);

  useEffect(() => {
    let active = true;
    void refreshAccessToken().finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshAccessToken]);

  const signIn = useCallback(
    async (credentials: Credentials) => {
      const response = await fetch(API_BASE_URL + '/api/v1/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      const session = await parseSession(response);
      applySession(session);
    },
    [applySession],
  );

  const register = useCallback(
    async (input: Registration) => {
      const response = await fetch(API_BASE_URL + '/api/v1/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      const session = await parseSession(response);
      applySession(session);
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    const csrfToken = readCsrfCookie();
    try {
      if (csrfToken) {
        await fetch(API_BASE_URL + '/api/v1/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-csrf-token': csrfToken },
        });
      }
    } finally {
      setUser(null);
      setAccessToken(null);
    }
  }, []);

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      let token = accessToken ?? (await refreshAccessToken());
      if (!token) return new Response(null, { status: 401 });

      const send = (bearer: string) => {
        const headers = new Headers(init.headers);
        headers.set('authorization', 'Bearer ' + bearer);
        return fetch(API_BASE_URL + path, {
          ...init,
          headers,
          credentials: 'include',
        });
      };

      let response = await send(token);
      if (response.status === 401) {
        token = await refreshAccessToken();
        if (token) response = await send(token);
      }
      return response;
    },
    [accessToken, refreshAccessToken],
  );

  const value = useMemo(
    () => ({ user, isLoading, signIn, register, signOut, apiFetch }),
    [user, isLoading, signIn, register, signOut, apiFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
