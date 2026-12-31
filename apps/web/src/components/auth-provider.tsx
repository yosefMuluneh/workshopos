'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  authSessionResponseSchema,
  currentUserResponseSchema,
  type PublicUser,
} from '@workshopos/contracts';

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
  const cookie = document.cookie.split('; ').find((item) => item.startsWith('workshopos_csrf='));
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

async function fetchCurrentUser(accessToken: string): Promise<PublicUser> {
  const response = await fetch('/api/auth/me', {
    credentials: 'include',
    headers: { authorization: 'Bearer ' + accessToken },
    cache: 'no-store',
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = currentUserResponseSchema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error('We could not verify your account. Please sign in again.');
  }
  return parsed.data.user;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const applySession = useCallback((session: { user: PublicUser; accessToken: string }) => {
    setUser(session.user);
    setAccessToken(session.accessToken);
  }, []);

  const refreshAccessToken = useCallback(() => {
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const refreshPromise = (async () => {
      const csrfToken = readCsrfCookie();
      if (!csrfToken) {
        setUser(null);
        setAccessToken(null);
        return null;
      }

      try {
        const response = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-csrf-token': csrfToken },
        });
        const session = await parseSession(response);
        const currentUser = await fetchCurrentUser(session.accessToken);
        applySession({ user: currentUser, accessToken: session.accessToken });
        return session.accessToken;
      } catch {
        setUser(null);
        setAccessToken(null);
        return null;
      }
    })();

    refreshPromiseRef.current = refreshPromise;
    void refreshPromise.finally(() => {
      if (refreshPromiseRef.current === refreshPromise) {
        refreshPromiseRef.current = null;
      }
    });
    return refreshPromise;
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
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      const session = await parseSession(response);
      const currentUser = await fetchCurrentUser(session.accessToken);
      applySession({ user: currentUser, accessToken: session.accessToken });
    },
    [applySession],
  );

  const register = useCallback(
    async (input: Registration) => {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      const session = await parseSession(response);
      const currentUser = await fetchCurrentUser(session.accessToken);
      applySession({ user: currentUser, accessToken: session.accessToken });
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    const csrfToken = readCsrfCookie();
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        ...(csrfToken ? { headers: { 'x-csrf-token': csrfToken } } : {}),
      });
    } catch {
      // Keep the UI signed out even if the network is unavailable.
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

        if (init.body !== undefined && init.body !== null && !headers.has('content-type')) {
          if (typeof init.body === 'string') {
            headers.set('content-type', 'application/json');
          }
        }

        return fetch(path, {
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
