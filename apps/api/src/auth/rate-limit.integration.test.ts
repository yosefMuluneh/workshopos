import { randomUUID } from 'node:crypto';

import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { createAuthRateLimiters } from './rate-limit.js';
import { AuthService } from './service.js';
import { prisma } from '../db/client.js';

const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });
const rateLimiters = createAuthRateLimiters(redis, 'workshopos:test:' + randomUUID());
const authService = new AuthService(prisma, {
  accessTokenSecret: env.AUTH_ACCESS_TOKEN_SECRET,
  accessTokenTtlSeconds: env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
  refreshTokenTtlDays: env.AUTH_REFRESH_TOKEN_TTL_DAYS,
  passwordResetTtlMinutes: env.AUTH_PASSWORD_RESET_TTL_MINUTES,
  tokenEncryptionKey: Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
});

const app = createApp({
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
  corsOrigin: env.CORS_ORIGIN,
  authService,
  authRateLimiters: rateLimiters,
});

describe('Redis-backed authentication rate limits', () => {
  beforeAll(async () => {
    await Promise.all([redis.ping(), prisma.$connect()]);
  });

  afterAll(async () => {
    await Promise.all([redis.quit(), prisma.$disconnect()]);
  });

  it('limits login attempts per client IP', async () => {
    const email = 'login-limit-' + randomUUID() + '@example.test';

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', env.CORS_ORIGIN)
        .send({ email, password: 'incorrect-password' });
      expect(response.status).toBe(401);
    }

    const limited = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email, password: 'incorrect-password' });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });

  it('limits password recovery attempts per client IP', async () => {
    const email = 'rate-limit-' + randomUUID() + '@example.test';

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await request(app)
        .post('/api/v1/auth/password/forgot')
        .send({ email });
      expect(response.status).toBe(202);
    }

    const limited = await request(app)
      .post('/api/v1/auth/password/forgot')
      .send({ email });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});
