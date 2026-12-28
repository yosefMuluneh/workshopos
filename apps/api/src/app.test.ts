import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp, isEmailUniqueConflict } from './app.js';

describe('health endpoints', () => {
  it('reports liveness without depending on external services', async () => {
    const app = createApp({ checkDatabase: vi.fn() });

    const response = await request(app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('writes structured request logs without query-string secrets', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      const app = createApp({ checkDatabase: vi.fn() });
      const response = await request(app).get('/missing?token=do-not-log');

      expect(response.status).toBe(404);
      const entry = JSON.parse(String(log.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(entry).toMatchObject({
        level: 'info',
        event: 'http.request.completed',
        method: 'GET',
        path: '/missing',
        statusCode: 404,
      });
      expect(entry.requestId).toBe(response.headers['x-request-id']);
      expect(typeof entry.durationMs).toBe('number');
      expect(JSON.stringify(entry)).not.toContain('do-not-log');
    } finally {
      log.mockRestore();
    }
  });

  it('returns a safe 400 response with a request ID for malformed JSON', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      const app = createApp({ checkDatabase: vi.fn() });
      const response = await request(app)
        .post('/not-found')
        .set('Content-Type', 'application/json')
        .send('{invalid');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_JSON');
      expect(response.headers['x-request-id']).toBeTruthy();
      const entry = JSON.parse(String(log.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(entry).toMatchObject({
        event: 'http.request.completed',
        method: 'POST',
        path: '/not-found',
        statusCode: 400,
      });
    } finally {
      log.mockRestore();
    }
  });

  it('recognizes duplicate emails from Prisma driver-adapter metadata', () => {
    const error = {
      code: 'P2002',
      meta: {
        driverAdapterError: {
          cause: {
            constraint: { index: 'users_email_key' },
          },
        },
        modelName: 'User',
      },
    };

    expect(isEmailUniqueConflict(error)).toBe(true);
  });

  it('recognizes duplicate emails from standard Prisma metadata', () => {
    expect(
      isEmailUniqueConflict({
        code: 'P2002',
        meta: { target: ['email'] },
      }),
    ).toBe(true);
  });

  it('does not classify unrelated unique constraints as duplicate emails', () => {
    expect(
      isEmailUniqueConflict({
        code: 'P2002',
        meta: {
          driverAdapterError: {
            cause: {
              constraint: { index: 'organizations_slug_key' },
            },
          },
        },
      }),
    ).toBe(false);
  });

  it('reports readiness when PostgreSQL and Redis respond', async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockResolvedValue(undefined),
      checkRedis: vi.fn().mockResolvedValue(undefined),
    });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ready',
      checks: { database: 'ok', redis: 'ok', worker: 'ok' },
    });
  });

  it('returns 503 when PostgreSQL is unavailable', async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockRejectedValue(new Error('connection refused')),
      checkRedis: vi.fn().mockResolvedValue(undefined),
    });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'not_ready',
      checks: { database: 'unavailable', redis: 'ok', worker: 'ok' },
    });
  });

  it('returns 503 when a readiness dependency does not respond before the timeout', async () => {
    const app = createApp({
      checkDatabase: () => new Promise<void>(() => undefined),
      healthCheckTimeoutMs: 10,
    });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'not_ready',
      checks: { database: 'unavailable', redis: 'ok', worker: 'ok' },
    });
  });

  it('returns 503 when Redis is unavailable', async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockResolvedValue(undefined),
      checkRedis: vi.fn().mockRejectedValue(new Error('connection refused')),
    });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'not_ready',
      checks: { database: 'ok', redis: 'unavailable', worker: 'ok' },
    });
  });

  it('returns 503 when the background worker heartbeat is stale or unavailable', async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockResolvedValue(undefined),
      checkRedis: vi.fn().mockResolvedValue(undefined),
      checkWorker: vi.fn().mockRejectedValue(new Error('worker heartbeat is stale')),
    });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'not_ready',
      checks: { database: 'ok', redis: 'ok', worker: 'unavailable' },
    });
  });
});
