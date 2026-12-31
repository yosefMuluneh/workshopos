import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const TRUSTED_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:3000';
const ALLOWED_ACTIONS = new Set(['login', 'register', 'refresh', 'logout']);
const SECURE_COOKIES =
  process.env.AUTH_COOKIE_SECURE === 'true' ||
  (process.env.AUTH_COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production');

function clearProxyCookies(response: NextResponse) {
  const secure = SECURE_COOKIES;
  response.cookies.set('workshopos_refresh', '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 0,
  });
  response.cookies.set('workshopos_csrf', '', {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

function forwardCookies(upstream: Response, response: NextResponse) {
  const headers = upstream.headers as Headers & { getSetCookie?: () => string[] };
  const cookies = headers.getSetCookie?.() ?? [];
  for (const cookie of cookies) {
    const [pair, ...attributes] = cookie.split(';').map((part) => part.trim());
    const separator = pair?.indexOf('=') ?? -1;
    if (separator <= 0) continue;

    const name = pair!.slice(0, separator);
    const value = pair!.slice(separator + 1);
    const options = new Map<string, string>(
      attributes.map((attribute): [string, string] => {
        const index = attribute.indexOf('=');
        return index === -1
          ? [attribute.toLowerCase(), 'true']
          : [attribute.slice(0, index).toLowerCase(), attribute.slice(index + 1)];
      }),
    );
    const maxAgeValue = options.get('max-age');
    const expiresValue = options.get('expires');
    const sameSiteValue = options.get('samesite')?.toLowerCase();
    const sameSite = sameSiteValue === 'strict' || sameSiteValue === 'none' ? sameSiteValue : 'lax';

    response.cookies.set(name, value, {
      httpOnly: options.has('httponly'),
      secure: options.has('secure'),
      sameSite,
      path: name === 'workshopos_refresh' ? '/api/auth' : (options.get('path') ?? '/'),
      ...(maxAgeValue !== undefined && Number.isFinite(Number(maxAgeValue))
        ? { maxAge: Number(maxAgeValue) }
        : {}),
      ...(expiresValue ? { expires: new Date(expiresValue) } : {}),
    });
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (request.headers.get('origin') !== TRUSTED_ORIGIN) {
    return NextResponse.json(
      { error: { code: 'CSRF_ORIGIN_REJECTED', message: 'The request origin is not allowed.' } },
      { status: 403 },
    );
  }
  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'The authentication action was not found.' } },
      { status: 404 },
    );
  }

  const headers = new Headers({
    origin: TRUSTED_ORIGIN,
    accept: 'application/json',
  });
  const contentType = request.headers.get('content-type');
  if (contentType && action !== 'refresh' && action !== 'logout') {
    headers.set('content-type', contentType);
  }
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const csrfToken = request.headers.get('x-csrf-token');
  if (csrfToken) headers.set('x-csrf-token', csrfToken);

  try {
    const body = action === 'login' || action === 'register' ? await request.text() : undefined;
    const upstream = await fetch(API_BASE_URL + '/api/v1/auth/' + action, {
      method: 'POST',
      headers,
      ...(body === undefined ? {} : { body }),
      cache: 'no-store',
    });
    const response = new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      },
    });
    forwardCookies(upstream, response);
    if (action === 'logout' || (action === 'refresh' && [401, 403].includes(upstream.status))) {
      clearProxyCookies(response);
    }
    return response;
  } catch {
    const response = NextResponse.json(
      {
        error: { code: 'AUTH_SERVICE_UNAVAILABLE', message: 'The account service is unavailable.' },
      },
      { status: 502 },
    );
    if (action === 'logout') clearProxyCookies(response);
    return response;
  }
}
