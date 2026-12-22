import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from './app.js';

describe('health endpoints', () => {
  it('reports liveness without depending on external services', async () => {
    const app = createApp({ checkDatabase: vi.fn() });

    const response = await request(app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('reports readiness when PostgreSQL responds', async () => {
    const app = createApp({ checkDatabase: vi.fn().mockResolvedValue(undefined) });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready', checks: { database: 'ok' } });
  });

  it('returns 503 when PostgreSQL is unavailable', async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockRejectedValue(new Error('connection refused')),
    });

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'not_ready',
      checks: { database: 'unavailable' },
    });
  });
});
