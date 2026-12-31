import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const allowedMethods = new Set(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function proxy(request: NextRequest, context: RouteContext) {
  if (!allowedMethods.has(request.method)) {
    return NextResponse.json(
      { error: { code: 'METHOD_NOT_ALLOWED', message: 'This request method is not supported.' } },
      { status: 405 },
    );
  }

  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' } },
      { status: 401 },
    );
  }

  const { path } = await context.params;
  if (path.length === 0 || path.some((segment) => !/^[a-zA-Z0-9_-]+$/.test(segment))) {
    return NextResponse.json(
      { error: { code: 'INVALID_PATH', message: 'The requested API path is invalid.' } },
      { status: 400 },
    );
  }

  const upstreamUrl =
    API_BASE_URL + '/api/v1/' + path.map(encodeURIComponent).join('/') + request.nextUrl.search;
  const headers = new Headers({
    authorization,
    accept: 'application/json',
  });
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  // Forward the reservation idempotency token to the API. The proxy must
  // explicitly preserve this header because it is not part of the defaults above.
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey) headers.set('idempotency-key', idempotencyKey);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      ...(request.method === 'GET' || request.method === 'DELETE'
        ? {}
        : { body: await request.arrayBuffer() }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'API_UNAVAILABLE',
          message: 'The requested service is temporarily unavailable.',
        },
      },
      { status: 502 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
