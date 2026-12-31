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
import { PublicExperienceService } from '../public/service.js';
import { CustomerExperienceService } from './service.js';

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
  publicExperienceService: new PublicExperienceService(prisma),
  customerService: new CustomerExperienceService(prisma),
  authRateLimiters: passThrough,
});

const emails: string[] = [];
const organizationIds: string[] = [];
const password = 'correct-horse-battery-staple-42';

async function register() {
  const email = 'customer-history-' + randomUUID() + '@example.test';
  emails.push(email);
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({ email, password, displayName: 'Customer History Test' });
  expect(response.status).toBe(201);
  return {
    userId: response.body.user.id as string,
    token: response.body.accessToken as string,
  };
}

function bearer(token: string) {
  return { Authorization: 'Bearer ' + token };
}

describe.sequential('customer reservation history API integration', () => {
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
      await prisma.auditLog.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    }
    if (emails.length) {
      const users = await prisma.user.findMany({
        where: { email: { in: emails } },
        select: { id: true },
      });
      const ids = users.map(({ id }) => id);
      if (ids.length) {
        await prisma.reservation.deleteMany({ where: { userId: { in: ids } } });
        await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
        await prisma.refreshSession.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    }
    await prisma.$disconnect();
  });

  it('requires authentication and returns only the token owner reservations with bounded filtering and pagination', async () => {
    const unauthenticated = await request(app).get('/api/v1/me/reservations');
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('UNAUTHENTICATED');

    const customer = await register();
    const otherCustomer = await register();

    const organizationResponse = await request(app)
      .post('/api/v1/organizations')
      .set(bearer(customer.token))
      .send({ name: 'Customer History ' + randomUUID().slice(0, 8) });
    expect(organizationResponse.status).toBe(201);
    const organizationId = organizationResponse.body.organization.id as string;
    organizationIds.push(organizationId);

    const workshop = await prisma.workshop.create({
      data: {
        organizationId,
        slug: 'history-' + randomUUID().slice(0, 8),
        title: 'Reservation History Workshop',
      },
    });

    const sessions = [];
    for (let index = 0; index < 3; index += 1) {
      const startsAt = new Date(Date.now() + (index + 10) * 24 * 60 * 60 * 1000);
      const session = await prisma.session.create({
        data: {
          organizationId,
          workshopId: workshop.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
          capacity: 20,
        },
      });
      sessions.push(session);
    }

    const reservationStatuses = ['CONFIRMED', 'CANCELLED', 'ATTENDED'] as const;
    for (let index = 0; index < sessions.length; index += 1) {
      await prisma.reservation.create({
        data: {
          organizationId,
          sessionId: sessions[index]!.id,
          userId: customer.userId,
          reference: randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase(),
          quantity: index + 1,
          status: reservationStatuses[index]!,
          cancelledAt: index === 1 ? new Date() : null,
        },
      });
    }

    await prisma.reservation.create({
      data: {
        organizationId,
        sessionId: sessions[0]!.id,
        userId: otherCustomer.userId,
        reference: randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase(),
        quantity: 1,
        status: 'CONFIRMED',
      },
    });

    const all = await request(app)
      .get('/api/v1/me/reservations?userId=' + otherCustomer.userId)
      .set(bearer(customer.token));
    expect(all.status).toBe(200);
    expect(all.body.reservations).toHaveLength(3);
    expect(all.body.pagination).toEqual({ page: 1, pageSize: 12, total: 3, totalPages: 1 });
    expect(all.body.reservations.map((item: { status: string }) => item.status).sort()).toEqual([
      'ATTENDED',
      'CANCELLED',
      'CONFIRMED',
    ]);
    const quantityThree = all.body.reservations.find(
      (item: { quantity: number }) => item.quantity === 3,
    );
    expect(quantityThree).toMatchObject({
      workshop: { title: 'Reservation History Workshop' },
      organization: { name: organizationResponse.body.organization.name },
      venue: null,
    });
    expect(quantityThree).not.toHaveProperty('userId');
    expect(quantityThree).not.toHaveProperty('idempotencyKey');

    const filtered = await request(app)
      .get('/api/v1/me/reservations?status=CANCELLED')
      .set(bearer(customer.token));
    expect(filtered.status).toBe(200);
    expect(filtered.body.reservations).toHaveLength(1);
    expect(filtered.body.reservations[0].status).toBe('CANCELLED');
    expect(filtered.body.pagination.total).toBe(1);

    const paginated = await request(app)
      .get('/api/v1/me/reservations?page=2&pageSize=2')
      .set(bearer(customer.token));
    expect(paginated.status).toBe(200);
    expect(paginated.body.reservations).toHaveLength(1);
    expect(paginated.body.pagination).toEqual({ page: 2, pageSize: 2, total: 3, totalPages: 2 });

    const otherCustomerHistory = await request(app)
      .get('/api/v1/me/reservations')
      .set(bearer(otherCustomer.token));
    expect(otherCustomerHistory.status).toBe(200);
    expect(otherCustomerHistory.body.reservations).toHaveLength(1);
    expect(otherCustomerHistory.body.reservations[0].reference).not.toBe(
      all.body.reservations[0].reference,
    );
  });

  it('rejects invalid pagination and reservation status filters', async () => {
    const customer = await register();
    const invalidPage = await request(app)
      .get('/api/v1/me/reservations?page=0')
      .set(bearer(customer.token));
    expect(invalidPage.status).toBe(400);
    expect(invalidPage.body.error.code).toBe('VALIDATION_ERROR');

    const invalidStatus = await request(app)
      .get('/api/v1/me/reservations?status=REFUNDED')
      .set(bearer(customer.token));
    expect(invalidStatus.status).toBe(400);
    expect(invalidStatus.body.error.code).toBe('VALIDATION_ERROR');
  });
});
