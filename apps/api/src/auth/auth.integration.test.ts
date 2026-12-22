import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { prisma } from '../db/client.js';
import { decryptToken } from './crypto.js';
import { CSRF_COOKIE, REFRESH_COOKIE } from './routes.js';
import { AuthService } from './service.js';
import type { AuthRateLimiters } from './rate-limit.js';

const passThrough: AuthRateLimiters = {
  standard: (_request, _response, next) => next(),
  recovery: (_request, _response, next) => next(),
};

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
  authRateLimiters: passThrough,
});

const testEmails: string[] = [];
const originalPassword = 'correct-horse-battery-staple-42';

function cookieEntry(response: { headers: Record<string, unknown> }, name: string): string {
  const rawCookies = response.headers['set-cookie'];
  const cookies = Array.isArray(rawCookies)
    ? rawCookies.filter((cookie: unknown): cookie is string => typeof cookie === 'string')
    : [];
  const entry = cookies.find((cookie) => cookie.startsWith(name + '='));
  if (!entry) throw new Error('Expected cookie ' + name + '.');
  return entry;
}

function cookieValue(response: { headers: Record<string, unknown> }, name: string): string {
  return cookieEntry(response, name).split(';', 1)[0]!.slice(name.length + 1);
}
function cookieHeader(refreshToken: string, csrfToken: string): string {
  return REFRESH_COOKIE + '=' + refreshToken + '; ' + CSRF_COOKIE + '=' + csrfToken;
}

function newEmail(): string {
  const email = 'auth-test-' + randomUUID() + '@example.test';
  testEmails.push(email);
  return email;
}

async function register(email = newEmail()) {
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({
    email,
    password: originalPassword,
    displayName: 'Integration Test',
  });
  expect(response.status).toBe(201);
  expect(response.body.csrfToken).toBe(cookieValue(response, CSRF_COOKIE));
  return {
    email,
    accessToken: response.body.accessToken as string,
    userId: response.body.user.id as string,
    refreshToken: cookieValue(response, REFRESH_COOKIE),
    csrfToken: cookieValue(response, CSRF_COOKIE),
  };
}

describe.sequential('authentication API integration', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (testEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: testEmails } },
        select: { id: true },
      });
      const userIds = users.map((user) => user.id);
      if (userIds.length > 0) {
        await prisma.outboxEvent.deleteMany({
          where: {
            aggregateId: { in: userIds },
            eventType: 'auth.password_reset.requested',
          },
        });
        await prisma.auditLog.deleteMany({
          where: { actorUserId: { in: userIds } },
        });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('registers and resolves the current user with secure cookies', async () => {
    const account = await register();

    const registration = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', env.CORS_ORIGIN)
      .send({
        email: newEmail(),
        password: originalPassword,
        displayName: 'Cookie Flags',
      });
    expect(registration.status).toBe(201);
    expect(cookieEntry(registration, REFRESH_COOKIE)).toMatch(/HttpOnly/i);
    expect(cookieEntry(registration, REFRESH_COOKIE)).toContain('Path=/api/v1/auth');
    expect(cookieEntry(registration, CSRF_COOKIE)).not.toMatch(/HttpOnly/i);
    expect(cookieEntry(registration, CSRF_COOKIE)).toMatch(/;\s*Path=\/(?:;|$)/i);

    const session = await prisma.refreshSession.findFirst({
      where: { userId: account.userId },
    });
    expect(session).not.toBeNull();
    expect(session?.tokenHash).not.toBe(account.refreshToken);
    expect(session?.tokenHash).toHaveLength(64);

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + account.accessToken);

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      id: account.userId,
      email: account.email,
      displayName: 'Integration Test',
    });
  });

  it('normalizes email addresses and rejects duplicate accounts', async () => {
    const email = newEmail();
    const account = await register(email);
    expect(account.email).toBe(email);

    const duplicate = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', env.CORS_ORIGIN)
      .send({
        email: email.toUpperCase(),
        password: originalPassword,
        displayName: 'Duplicate Account',
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('RESOURCE_CONFLICT');
  });

  it('rotates refresh tokens and isolates replay revocation by device', async () => {
    const account = await register();
    const secondLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: originalPassword });
    expect(secondLogin.status).toBe(200);

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken);

    expect(rotated.status).toBe(200);
    const nextRefreshToken = cookieValue(rotated, REFRESH_COOKIE);
    const nextCsrfToken = cookieValue(rotated, CSRF_COOKIE);
    expect(rotated.body.csrfToken).toBe(nextCsrfToken);
    expect(nextRefreshToken).not.toBe(account.refreshToken);

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, nextCsrfToken))
      .set('x-csrf-token', nextCsrfToken);

    expect(replay.status).toBe(401);

    const currentUser = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + (rotated.body.accessToken as string));
    expect(currentUser.status).toBe(401);

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: account.userId, revokedAt: null },
    });
    expect(activeSessions).toBe(1);

    const unaffectedDevice = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + (secondLogin.body.accessToken as string));
    expect(unaffectedDevice.status).toBe(200);
  });

  it('detects concurrent refresh attempts and revokes the compromised family', async () => {
    const account = await register();
    const refreshRequest = () =>
      request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', env.CORS_ORIGIN)
        .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
        .set('x-csrf-token', account.csrfToken);

    const responses = await Promise.all([refreshRequest(), refreshRequest()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: account.userId, revokedAt: null },
    });
    expect(activeSessions).toBe(0);

    const successfulRefresh = responses.find((response) => response.status === 200);
    const invalidatedAccess = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + successfulRefresh?.body.accessToken);
    expect(invalidatedAccess.status).toBe(401);
  });

  it('serializes logout with refresh so a successor token cannot survive', async () => {
    const account = await register();
    const refresh = request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken);
    const logout = request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken);

    const [refreshResponse, logoutResponse] = await Promise.all([refresh, logout]);
    expect([200, 401]).toContain(refreshResponse.status);
    expect(logoutResponse.status).toBe(204);

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: account.userId, revokedAt: null },
    });
    expect(activeSessions).toBe(0);

    if (refreshResponse.status === 200) {
      const invalidatedAccess = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer ' + refreshResponse.body.accessToken);
      expect(invalidatedAccess.status).toBe(401);
    }
  });

  it('logout revokes the rotated session family', async () => {
    const account = await register();

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken);
    expect(rotated.status).toBe(200);

    const nextCsrfToken = cookieValue(rotated, CSRF_COOKIE);
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, nextCsrfToken))
      .set('x-csrf-token', nextCsrfToken);
    expect(logout.status).toBe(204);

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: account.userId, revokedAt: null },
    });
    expect(activeSessions).toBe(0);
  });

  it('resets a password once and revokes prior sessions', async () => {
    const account = await register();
    const secondLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: originalPassword });
    expect(secondLogin.status).toBe(200);

    const forgot = await request(app)
      .post('/api/v1/auth/password/forgot')
      .send({ email: account.email });
    expect(forgot.status).toBe(202);
    expect(forgot.body).toEqual({
      message: 'If an account exists for that email, password reset instructions will be sent.',
    });

    const repeatedRequests = await Promise.all([
      request(app).post('/api/v1/auth/password/forgot').send({ email: account.email }),
      request(app).post('/api/v1/auth/password/forgot').send({ email: account.email }),
    ]);
    for (const repeatedRequest of repeatedRequests) {
      expect(repeatedRequest.status).toBe(202);
    }
    const resetEventCount = await prisma.outboxEvent.count({
      where: {
        aggregateId: account.userId,
        eventType: 'auth.password_reset.requested',
      },
    });
    expect(resetEventCount).toBe(1);

    const event = await prisma.outboxEvent.findFirst({
      where: {
        aggregateId: account.userId,
        eventType: 'auth.password_reset.requested',
      },
      orderBy: { occurredAt: 'desc' },
    });
    expect(event).not.toBeNull();

    const payload = event?.payload as unknown as {
      tokenCiphertext: string;
      tokenNonce: string;
      tokenTag: string;
    };
    const resetToken = decryptToken(
      {
        ciphertext: payload.tokenCiphertext,
        nonce: payload.tokenNonce,
        tag: payload.tokenTag,
      },
      Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
    );
    const storedResetToken = await prisma.passwordResetToken.findFirst({
      where: { userId: account.userId },
    });
    expect(storedResetToken?.tokenHash).not.toBe(resetToken);
    expect(storedResetToken?.tokenHash).toHaveLength(64);

    const candidatePasswords = [
      'a-new-and-stronger-password-2026',
      'another-password-2026',
    ];
    const resetResponses = await Promise.all(
      candidatePasswords.map((password) =>
        request(app).post('/api/v1/auth/password/reset').send({
          token: resetToken,
          password,
        }),
      ),
    );
    expect(resetResponses.map((response) => response.status).sort()).toEqual([200, 400]);

    const successfulResetIndex = resetResponses.findIndex((response) => response.status === 200);
    const newPassword = candidatePasswords[successfulResetIndex]!;
    const replay = await request(app)
      .post('/api/v1/auth/password/reset')
      .send({ token: resetToken, password: 'another-password-2026' });
    expect(replay.status).toBe(400);

    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: originalPassword });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: newPassword });
    expect(newLogin.status).toBe(200);

    const losingPassword = candidatePasswords[1 - successfulResetIndex]!;
    const losingLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: losingPassword });
    expect(losingLogin.status).toBe(401);

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: account.userId, revokedAt: null },
    });
    // The two sessions created before the reset must be revoked. The successful
    // post-reset login above is expected to create one new active session.
    expect(activeSessions).toBe(1);

    const newAccessToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + (newLogin.body.accessToken as string));
    expect(newAccessToken.status).toBe(200);

    const oldAccessToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + account.accessToken);
    expect(oldAccessToken.status).toBe(401);

    const secondOldAccessToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + (secondLogin.body.accessToken as string));
    expect(secondOldAccessToken.status).toBe(401);
  });

  it('rejects cross-origin registration and login attempts', async () => {
    const registration = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', 'https://attacker.example')
      .send({
        email: newEmail(),
        password: originalPassword,
        displayName: 'Rejected Origin',
      });
    expect(registration.status).toBe(403);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://attacker.example')
      .send({ email: 'nobody@example.test', password: originalPassword });
    expect(login.status).toBe(403);
  });

  it('rejects cross-origin cookie mutations and requires a matching CSRF token', async () => {
    const account = await register();

    const rejectedOrigin = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://attacker.example')
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken);
    expect(rejectedOrigin.status).toBe(403);

    const rejectedToken = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', 'wrong-token');
    expect(rejectedToken.status).toBe(403);

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken);
    expect(logout.status).toBe(204);

    const revokedAccess = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + account.accessToken);
    expect(revokedAccess.status).toBe(401);
  });

  it('lists and revokes only sessions belonging to the authenticated user', async () => {
    const account = await register();
    const otherAccount = await register();
    const otherAccountSession = await prisma.refreshSession.findFirst({
      where: { userId: otherAccount.userId, revokedAt: null },
    });
    expect(otherAccountSession).not.toBeNull();

    const crossAccountRevoke = await request(app)
      .delete('/api/v1/auth/sessions/' + otherAccountSession!.id)
      .set('Authorization', 'Bearer ' + account.accessToken);
    expect(crossAccountRevoke.status).toBe(404);

    const otherSessionStillActive = await prisma.refreshSession.findFirst({
      where: { id: otherAccountSession!.id, revokedAt: null },
    });
    expect(otherSessionStillActive).not.toBeNull();

    const secondLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: originalPassword });
    expect(secondLogin.status).toBe(200);

    const sessions = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', 'Bearer ' + account.accessToken);
    expect(sessions.status).toBe(200);
    expect(sessions.body.sessions).toHaveLength(2);

    const otherSession = sessions.body.sessions.find(
      (session: { current: boolean }) => !session.current,
    ) as { id: string };
    const revoked = await request(app)
      .delete('/api/v1/auth/sessions/' + otherSession.id)
      .set('Authorization', 'Bearer ' + account.accessToken);
    expect(revoked.status).toBe(204);

    const stillActive = await prisma.refreshSession.findFirst({
      where: { id: otherSession.id, revokedAt: null },
    });
    expect(stillActive).toBeNull();
  });

  it('revokes every active session when the user signs out everywhere', async () => {
    const account = await register();
    const secondLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: account.email, password: originalPassword });
    expect(secondLogin.status).toBe(200);

    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Origin', env.CORS_ORIGIN)
      .set('Cookie', cookieHeader(account.refreshToken, account.csrfToken))
      .set('x-csrf-token', account.csrfToken)
      .set('Authorization', 'Bearer ' + account.accessToken);
    expect(logoutAll.status).toBe(204);

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: account.userId, revokedAt: null },
    });
    expect(activeSessions).toBe(0);

    const secondAccess = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + (secondLogin.body.accessToken as string));
    expect(secondAccess.status).toBe(401);
  });

  it('returns the same recovery response for unknown email addresses', async () => {
    const unknownEmail = newEmail();
    const response = await request(app)
      .post('/api/v1/auth/password/forgot')
      .send({ email: unknownEmail });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      message: 'If an account exists for that email, password reset instructions will be sent.',
    });
  });
});
