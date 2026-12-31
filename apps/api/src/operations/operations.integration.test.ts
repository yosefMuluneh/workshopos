import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AuthService } from '../auth/service.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import { env } from '../config/env.js';
import { prisma } from '../db/client.js';
import { createApp } from '../app.js';
import { OrganizationService } from '../organizations/service.js';
import { WorkshopOperationsService } from './service.js';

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
const operationsService = new WorkshopOperationsService(prisma);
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
  operationsService,
  authRateLimiters: passThrough,
});

const emails: string[] = [];
const organizationIds: string[] = [];
const password = 'correct-horse-battery-staple-42';

async function register() {
  const email = 'ops-test-' + randomUUID() + '@example.test';
  emails.push(email);
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({ email, password, displayName: 'Operations Test' });
  expect(response.status).toBe(201);
  return {
    email,
    userId: response.body.user.id as string,
    token: response.body.accessToken as string,
  };
}
function bearer(token: string) {
  return { Authorization: 'Bearer ' + token };
}
async function createOrganization(token: string) {
  const response = await request(app)
    .post('/api/v1/organizations')
    .set(bearer(token))
    .send({ name: 'Operations ' + randomUUID().slice(0, 8) });
  expect(response.status).toBe(201);
  organizationIds.push(response.body.organization.id as string);
  return response.body.organization.id as string;
}
function futureWindow(days = 14) {
  const startsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  startsAt.setUTCHours(10, 0, 0, 0);
  return { startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000) };
}

describe.sequential('workshop operations API integration', () => {
  beforeAll(async () => {
    await prisma.$connect();
    await prisma.category.upsert({
      where: { slug: 'operations-test' },
      update: { isActive: true },
      create: { name: 'Operations Test', slug: 'operations-test', description: 'Test category' },
    });
  });

  afterAll(async () => {
    if (organizationIds.length) {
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
    if (emails.length) {
      const users = await prisma.user.findMany({
        where: { email: { in: emails } },
        select: { id: true },
      });
      const ids = users.map(({ id }) => id);
      if (ids.length) {
        await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
        await prisma.refreshSession.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    }
    await prisma.$disconnect();
  });

  it('lists active categories and creates a draft workshop for an organization member with management rights', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const categories = await request(app).get('/api/v1/categories');
    expect(categories.status).toBe(200);
    expect(categories.body.categories.map((item: { slug: string }) => item.slug)).toContain(
      'operations-test',
    );

    const created = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({
        title: 'Intro to Woodworking',
        categoryId: categories.body.categories.find(
          (item: { slug: string }) => item.slug === 'operations-test',
        ).id,
      });
    expect(created.status).toBe(201);
    expect(created.body.workshop).toMatchObject({
      title: 'Intro to Woodworking',
      slug: 'intro-to-woodworking',
      status: 'DRAFT',
    });
  });

  it('creates and reuses custom categories for workshop creation and editing', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const first = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Custom Category Workshop', categoryName: '  Ethiopian Coffee  ' });
    expect(first.status).toBe(201);

    const category = await prisma.category.findUniqueOrThrow({
      where: { id: first.body.workshop.categoryId as string },
    });
    expect(category.name).toBe('Ethiopian Coffee');

    const second = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Coffee Tasting Workshop', categoryName: 'ethiopian coffee' });
    expect(second.status).toBe(201);
    expect(second.body.workshop.categoryId).toBe(first.body.workshop.categoryId);

    const changed = await request(app)
      .patch(
        '/api/v1/organizations/' +
          organizationId +
          '/workshops/' +
          second.body.workshop.id,
      )
      .set(bearer(owner.token))
      .send({ categoryName: 'Coffee Roasting' });
    expect(changed.status).toBe(200);
    expect(changed.body.workshop.categoryId).not.toBe(first.body.workshop.categoryId);
    expect(
      await prisma.category.findUnique({ where: { id: changed.body.workshop.categoryId } }),
    ).toMatchObject({ name: 'Coffee Roasting' });
  });

  it('requires a future scheduled session before publishing a draft workshop', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const workshop = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Pottery Basics' });
    expect(workshop.status).toBe(201);

    const blocked = await request(app)
      .post(
        '/api/v1/organizations/' +
          organizationId +
          '/workshops/' +
          workshop.body.workshop.id +
          '/publish',
      )
      .set(bearer(owner.token));
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('WORKSHOP_REQUIRES_SESSION');

    const venue = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/venues')
      .set(bearer(owner.token))
      .send({ name: 'Main Studio', timezone: 'Africa/Addis_Ababa' });
    expect(venue.status).toBe(201);
    const window = futureWindow();
    const session = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/sessions')
      .set(bearer(owner.token))
      .send({
        workshopId: workshop.body.workshop.id,
        venueId: venue.body.venue.id,
        startsAt: window.startsAt.toISOString(),
        endsAt: window.endsAt.toISOString(),
        capacity: 12,
      });
    expect(session.status).toBe(201);

    const published = await request(app)
      .post(
        '/api/v1/organizations/' +
          organizationId +
          '/workshops/' +
          workshop.body.workshop.id +
          '/publish',
      )
      .set(bearer(owner.token));
    expect(published.status).toBe(200);
    expect(published.body.workshop.status).toBe('PUBLISHED');
  });

  it('rejects overlapping scheduled sessions at the same venue', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const workshop = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Drawing Fundamentals' });
    const venue = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/venues')
      .set(bearer(owner.token))
      .send({ name: 'Gallery Room' });
    const window = futureWindow(21);
    const first = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/sessions')
      .set(bearer(owner.token))
      .send({
        workshopId: workshop.body.workshop.id,
        venueId: venue.body.venue.id,
        startsAt: window.startsAt.toISOString(),
        endsAt: window.endsAt.toISOString(),
        capacity: 8,
      });
    expect(first.status).toBe(201);
    const overlap = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/sessions')
      .set(bearer(owner.token))
      .send({
        workshopId: workshop.body.workshop.id,
        venueId: venue.body.venue.id,
        startsAt: new Date(window.startsAt.getTime() + 30 * 60 * 1000).toISOString(),
        endsAt: new Date(window.endsAt.getTime() + 30 * 60 * 1000).toISOString(),
        capacity: 8,
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('VENUE_TIME_CONFLICT');
  });

  it('allows only one concurrent session cancellation and rejects later edits', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const workshop = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Concurrent Session Lifecycle' });
    expect(workshop.status).toBe(201);

    const window = futureWindow(35);
    const created = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/sessions')
      .set(bearer(owner.token))
      .send({
        workshopId: workshop.body.workshop.id,
        startsAt: window.startsAt.toISOString(),
        endsAt: window.endsAt.toISOString(),
        capacity: 10,
      });
    expect(created.status).toBe(201);

    const sessionId = created.body.session.id as string;
    const cancelUrl =
      '/api/v1/organizations/' + organizationId + '/sessions/' + sessionId + '/cancel';
    const results = await Promise.all([
      request(app).post(cancelUrl).set(bearer(owner.token)),
      request(app).post(cancelUrl).set(bearer(owner.token)),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);

    const edit = await request(app)
      .patch('/api/v1/organizations/' + organizationId + '/sessions/' + sessionId)
      .set(bearer(owner.token))
      .send({ title: 'Should not update a cancelled session' });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('SESSION_NOT_SCHEDULED');
  });

  it('rejects workshop edits after the workshop has been archived', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const workshop = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Archived Workshop Guard' });
    expect(workshop.status).toBe(201);

    const workshopId = workshop.body.workshop.id as string;
    const archived = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops/' + workshopId + '/archive')
      .set(bearer(owner.token));
    expect(archived.status).toBe(200);

    const edit = await request(app)
      .patch('/api/v1/organizations/' + organizationId + '/workshops/' + workshopId)
      .set(bearer(owner.token))
      .send({ title: 'Must remain archived' });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('WORKSHOP_ARCHIVED');
  });

  it('enforces role permissions and tenant isolation for operational resources', async () => {
    const owner = await register();
    const staff = await register();
    const outsider = await register();
    const organizationId = await createOrganization(owner.token);
    await prisma.organizationMembership.create({
      data: { organizationId, userId: staff.userId, role: 'STAFF' },
    });
    const workshop = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Staff Read Only' });
    expect(workshop.status).toBe(201);

    const denied = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(staff.token))
      .send({ title: 'Not Allowed' });
    expect(denied.status).toBe(403);
    const hidden = await request(app)
      .get('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(outsider.token));
    expect(hidden.status).toBe(404);
  });

  it('rejects invalid booking windows and invalid time zones', async () => {
    const owner = await register();
    const organizationId = await createOrganization(owner.token);
    const workshop = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/workshops')
      .set(bearer(owner.token))
      .send({ title: 'Scheduling Rules' });
    const venue = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/venues')
      .set(bearer(owner.token))
      .send({ name: 'Test Venue', timezone: 'Not/A_Timezone' });
    expect(venue.status).toBe(400);
    expect(venue.body.error.code).toBe('INVALID_TIMEZONE');

    const window = futureWindow(28);
    const invalid = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/sessions')
      .set(bearer(owner.token))
      .send({
        workshopId: workshop.body.workshop.id,
        startsAt: window.startsAt.toISOString(),
        endsAt: window.endsAt.toISOString(),
        bookingOpensAt: window.startsAt.toISOString(),
        bookingClosesAt: window.endsAt.toISOString(),
        capacity: 10,
      });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('INVALID_BOOKING_WINDOW');
  });
});
