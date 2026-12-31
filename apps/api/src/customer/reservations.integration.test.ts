import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AuthService } from '../auth/service.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import { env } from '../config/env.js';
import { prisma } from '../db/client.js';
import { createApp } from '../app.js';
import { OrganizationService } from '../organizations/service.js';
import { WorkshopOperationsService } from '../operations/service.js';
import { CustomerExperienceService } from './service.js';
import { ReservationService } from './reservations.service.js';

const passThrough: AuthRateLimiters = {
  standard: (_request, _response, next) => next(),
  recovery: (_request, _response, next) => next(),
  operations: (_request, _response, next) => next(),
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
  organizationService: new OrganizationService(
    prisma,
    Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
  ),
  operationsService: new WorkshopOperationsService(prisma),
  customerService: new CustomerExperienceService(prisma),
  reservationService: new ReservationService(prisma),
  authRateLimiters: passThrough,
});

const emails: string[] = [];
const organizationIds: string[] = [];
const userIds: string[] = [];
const password = 'correct-horse-battery-staple-42';

async function register() {
  const email = 'reservation-engine-' + randomUUID() + '@example.test';
  emails.push(email);
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({ email, password, displayName: 'Reservation Engine Test' });
  expect(response.status).toBe(201);
  const userId = response.body.user.id as string;
  userIds.push(userId);
  return { userId, token: response.body.accessToken as string };
}

function bearer(token: string) {
  return { Authorization: 'Bearer ' + token };
}

async function createBookableSession(token: string, capacity: number) {
  const organization = await request(app)
    .post('/api/v1/organizations')
    .set(bearer(token))
    .send({ name: 'Reservation Org ' + randomUUID().slice(0, 8) });
  expect(organization.status).toBe(201);
  const organizationId = organization.body.organization.id as string;
  organizationIds.push(organizationId);

  const workshop = await request(app)
    .post('/api/v1/organizations/' + organizationId + '/workshops')
    .set(bearer(token))
    .send({ title: 'Reservation Workshop ' + randomUUID().slice(0, 8) });
  expect(workshop.status).toBe(201);
  const workshopId = workshop.body.workshop.id as string;

  const startsAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const session = await request(app)
    .post('/api/v1/organizations/' + organizationId + '/sessions')
    .set(bearer(token))
    .send({
      workshopId,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000).toISOString(),
      bookingOpensAt: new Date(Date.now() - 60 * 1000).toISOString(),
      bookingClosesAt: new Date(startsAt.getTime() - 60 * 60 * 1000).toISOString(),
      capacity,
    });
  expect(session.status).toBe(201);
  const sessionId = session.body.session.id as string;

  const published = await request(app)
    .post('/api/v1/organizations/' + organizationId + '/workshops/' + workshopId + '/publish')
    .set(bearer(token));
  expect(published.status).toBe(200);

  return { organizationId, sessionId };
}

describe.sequential('reservation engine API integration', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (organizationIds.length) {
      await prisma.reservation.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.session.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.workshop.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.venue.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.organizationInvitation.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.outboxEvent.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.auditLog.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    }
    if (userIds.length) {
      await prisma.idempotencyRecord.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.reservation.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } });
      await prisma.refreshSession.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it('creates a reservation and replays idempotently without double allocation', async () => {
    const owner = await register();
    const { sessionId } = await createBookableSession(owner.token, 5);
    const key = randomUUID();
    const first = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(owner.token), 'Idempotency-Key': key })
      .send({ sessionId, quantity: 2 });

    expect(first.status).toBe(201);
    const confirmationEvent = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateId: first.body.reservation.id as string,
        eventType: 'reservation.created',
      },
    });
    expect(confirmationEvent.payload).toMatchObject({
      email: (
        await prisma.user.findUniqueOrThrow({
          where: { id: owner.userId },
          select: { email: true },
        })
      ).email,
      reference: first.body.reservation.reference,
      quantity: 2,
    });
    expect(first.body.reservation).toMatchObject({
      quantity: 2,
      status: 'CONFIRMED',
      session: { id: sessionId },
    });

    const replay = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(owner.token), 'Idempotency-Key': key })
      .send({ sessionId, quantity: 2 });
    expect(replay.status).toBe(201);
    expect(replay.body).toEqual(first.body);

    const session = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.reservedCount).toBe(2);
    expect(await prisma.reservation.count({ where: { sessionId, status: 'CONFIRMED' } })).toBe(1);
  });

  it('rejects idempotency key reuse with a different request', async () => {
    const owner = await register();
    const { sessionId } = await createBookableSession(owner.token, 5);
    const key = randomUUID();
    const first = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(owner.token), 'Idempotency-Key': key })
      .send({ sessionId, quantity: 1 });
    expect(first.status).toBe(201);

    const reused = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(owner.token), 'Idempotency-Key': key })
      .send({ sessionId, quantity: 2 });
    expect(reused.status).toBe(409);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(1);
  });

  it('rejects duplicate active reservations and full capacity without leaking seats', async () => {
    const firstCustomer = await register();
    const secondCustomer = await register();
    const { sessionId } = await createBookableSession(firstCustomer.token, 2);

    const first = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(firstCustomer.token), 'Idempotency-Key': randomUUID() })
      .send({ sessionId, quantity: 2 });
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(firstCustomer.token), 'Idempotency-Key': randomUUID() })
      .send({ sessionId, quantity: 1 });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('RESERVATION_ALREADY_EXISTS');

    const full = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(secondCustomer.token), 'Idempotency-Key': randomUUID() })
      .send({ sessionId, quantity: 1 });
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe('SESSION_FULL');
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(2);
  });

  it('allows only the owner to cancel and releases capacity exactly once', async () => {
    const owner = await register();
    const other = await register();
    const { sessionId } = await createBookableSession(owner.token, 4);
    const created = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(owner.token), 'Idempotency-Key': randomUUID() })
      .send({ sessionId, quantity: 3 });
    expect(created.status).toBe(201);
    const reservationId = created.body.reservation.id as string;

    const hidden = await request(app)
      .post('/api/v1/me/reservations/' + reservationId + '/cancel')
      .set(bearer(other.token));
    expect(hidden.status).toBe(404);

    const cancelled = await request(app)
      .post('/api/v1/me/reservations/' + reservationId + '/cancel')
      .set(bearer(owner.token));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.reservation.status).toBe('CANCELLED');
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(0);

    const repeated = await request(app)
      .post('/api/v1/me/reservations/' + reservationId + '/cancel')
      .set(bearer(owner.token));
    expect(repeated.status).toBe(409);
    expect(repeated.body.error.code).toBe('RESERVATION_NOT_CANCELLABLE');
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(0);
  });

  it('prevents overselling when customers compete concurrently for the final seat', async () => {
    const firstCustomer = await register();
    const secondCustomer = await register();
    const { sessionId } = await createBookableSession(firstCustomer.token, 1);

    const results = await Promise.all([
      request(app)
        .post('/api/v1/me/reservations')
        .set({ ...bearer(firstCustomer.token), 'Idempotency-Key': randomUUID() })
        .send({ sessionId, quantity: 1 }),
      request(app)
        .post('/api/v1/me/reservations')
        .set({ ...bearer(secondCustomer.token), 'Idempotency-Key': randomUUID() })
        .send({ sessionId, quantity: 1 }),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    const session = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.reservedCount).toBe(1);
    expect(await prisma.reservation.count({ where: { sessionId, status: 'CONFIRMED' } })).toBe(1);
  });

  it('cancels all confirmed reservations when an organization cancels a session', async () => {
    const owner = await register();
    const customer = await register();
    const { organizationId, sessionId } = await createBookableSession(owner.token, 5);
    const created = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(customer.token), 'Idempotency-Key': randomUUID() })
      .send({ sessionId, quantity: 2 });
    expect(created.status).toBe(201);

    const cancelled = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/sessions/' + sessionId + '/cancel')
      .set(bearer(owner.token));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.session.status).toBe('CANCELLED');
    expect(cancelled.body.session.reservedCount).toBe(0);

    const reservation = await prisma.reservation.findUniqueOrThrow({
      where: { id: created.body.reservation.id as string },
    });
    expect(reservation.status).toBe('CANCELLED');
    expect(reservation.cancelledAt).toBeInstanceOf(Date);
    const cancellationEvent = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        organizationId,
        aggregateId: reservation.id,
        eventType: 'reservation.cancelled',
      },
    });
    expect(cancellationEvent.payload).toMatchObject({
      reference: reservation.reference,
    });
  });

  it('requires authentication, an idempotency key, and a bounded quantity', async () => {
    const unauthenticated = await request(app)
      .post('/api/v1/me/reservations')
      .send({ sessionId: randomUUID(), quantity: 1 });
    expect(unauthenticated.status).toBe(401);

    const customer = await register();
    const { sessionId } = await createBookableSession(customer.token, 4);
    const missingKey = await request(app)
      .post('/api/v1/me/reservations')
      .set(bearer(customer.token))
      .send({ sessionId, quantity: 1 });
    expect(missingKey.status).toBe(400);
    expect(missingKey.body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');

    const excessiveQuantity = await request(app)
      .post('/api/v1/me/reservations')
      .set({ ...bearer(customer.token), 'Idempotency-Key': randomUUID() })
      .send({ sessionId, quantity: 9 });
    expect(excessiveQuantity.status).toBe(400);
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(0);
  });

  it('rolls back capacity for concurrent same-customer requests', async () => {
    const customer = await register();
    const { sessionId } = await createBookableSession(customer.token, 5);

    const results = await Promise.all([
      request(app)
        .post('/api/v1/me/reservations')
        .set({ ...bearer(customer.token), 'Idempotency-Key': randomUUID() })
        .send({ sessionId, quantity: 1 }),
      request(app)
        .post('/api/v1/me/reservations')
        .set({ ...bearer(customer.token), 'Idempotency-Key': randomUUID() })
        .send({ sessionId, quantity: 1 }),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    const session = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.reservedCount).toBe(1);
    expect(await prisma.reservation.count({ where: { sessionId, status: 'CONFIRMED' } })).toBe(1);
  });

  it('replays concurrent requests that share the same idempotency key', async () => {
    const customer = await register();
    const { sessionId } = await createBookableSession(customer.token, 4);
    const key = randomUUID();

    const results = await Promise.all([
      request(app)
        .post('/api/v1/me/reservations')
        .set({ ...bearer(customer.token), 'Idempotency-Key': key })
        .send({ sessionId, quantity: 2 }),
      request(app)
        .post('/api/v1/me/reservations')
        .set({ ...bearer(customer.token), 'Idempotency-Key': key })
        .send({ sessionId, quantity: 2 }),
    ]);

    expect(results.map(({ status }) => status)).toEqual([201, 201]);
    expect(results[0]!.body).toEqual(results[1]!.body);
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(2);
    expect(await prisma.reservation.count({ where: { sessionId, status: 'CONFIRMED' } })).toBe(1);
  });
});
