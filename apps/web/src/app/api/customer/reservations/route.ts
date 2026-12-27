import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export async function GET(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization) {
    return NextResponse.json(
      { error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' } },
      { status: 401 },
    );
  }

  try {
    const upstream = await fetch(
      API_BASE_URL + '/api/v1/me/reservations' + request.nextUrl.search,
      {
        headers: { authorization, accept: 'application/json' },
        cache: 'no-store',
      },
    );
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
          code: 'CUSTOMER_SERVICE_UNAVAILABLE',
          message: 'Reservations are temporarily unavailable.',
        },
      },
      { status: 502 },
    );
  }
}
