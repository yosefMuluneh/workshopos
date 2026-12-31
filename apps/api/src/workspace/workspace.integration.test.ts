import { randomUUID } from 'node:crypto';

import request from 'supertest';
import {
  organizationWorkspaceDashboardResponseSchema,
  organizationWorkspaceReservationListResponseSchema,
  organizationWorkspaceReservationSchema,
} from '@workshopos/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { AuthService } from '../auth/service.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import { env } from '../config/env.js';
import { prisma } from '../db/client.js';
import { CustomerExperienceService } from '../customer/service.js';
import { ReservationService } from '../customer/reservations.service.js';
import { OrganizationService } from '../organizations/service.js';
import { WorkshopOperationsService } from '../operations/service.js';
import { OrganizationWorkspaceService } from './service.js';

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
  workspaceService: new OrganizationWorkspaceService(prisma),
  authRateLimiters: passThrough,
});

const organizationIds: string[] = [];
const userIds: string[] = [];
const password = 'correct-horse-battery-staple-42';

async function register(email = 'workspace-' + randomUUID() + '@example.test') {
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({ email, password, displayName: 'Reservation Engine Test' });
  expect(response.status).toBe(201);
  const userId = response.body.user.id as string;
  userIds.push(userId);
  return { email, userId, token: response.body.accessToken as string };
}

function bearer(token: string) {
  return { Authorization: 'Bearer ' + token };
}

async function createBookableSession(token: string, capacity = 5) {
  const organization = await request(app)
    .post('/api/v1/organizations')
    .set(bearer(token))
    .send({ name: 'Workspace Org ' + randomUUID().slice(0, 8) });
  expect(organization.status).toBe(201);
  const organizationId = organization.body.organization.id as string;
  organizationIds.push(organizationId);

  const workshop = await request(app)
    .post('/api/v1/organizations/' + organizationId + '/workshops')
    .set(bearer(token))
    .send({ title: 'Workspace Workshop ' + randomUUID().slice(0, 8) });
  expect(workshop.status).toBe(201);
  const workshopId = workshop.body.workshop.id as string;

  const startsAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const session = await request(app)
    .post('/api/v1/organizations/' + organizationId + '/sessions')
    .set(bearer(token))
    .send({
      workshopId,
      title: 'Workspace session',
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

async function inviteMember(
  ownerToken: string,
  organizationId: string,
  role: 'ADMIN' | 'WORKSHOP_MANAGER' | 'STAFF',
) {
  const member = await register();
  const invitation = await request(app)
    .post('/api/v1/organizations/' + organizationId + '/invitations')
    .set(bearer(ownerToken))
    .send({ email: member.email, role });
  expect(invitation.status).toBe(201);

  const accepted = await request(app)
    .post('/api/v1/organizations/invitations/accept')
    .set(bearer(member.token))
    .send({ token: invitation.body.token });
  expect(accepted.status).toBe(200);
  return member;
}

async function createReservation(token: string, sessionId: string, quantity = 1) {
  return request(app)
    .post('/api/v1/me/reservations')
    .set({ ...bearer(token), 'Idempotency-Key': randomUUID() })
    .send({ sessionId, quantity });
}

describe.sequential('organization workspace API integration', () => {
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

  it('returns real dashboard aggregates, reservation filters, details, and participants', async () => {
    const owner = await register();
    const { organizationId, sessionId } = await createBookableSession(owner.token, 6);
    const created = await createReservation(owner.token, sessionId, 2);
    expect(created.status).toBe(201);

    const dashboard = await request(app)
      .get('/api/v1/organizations/' + organizationId + '/workspace/dashboard')
      .set(bearer(owner.token));
    expect(dashboard.status).toBe(200);
    expect(() =>
      organizationWorkspaceDashboardResponseSchema.parse(dashboard.body.dashboard),
    ).not.toThrow();
    expect(dashboard.body.dashboard.summary.workshops.PUBLISHED).toBe(1);
    expect(dashboard.body.dashboard.summary.sessions.upcoming).toBe(1);
    expect(dashboard.body.dashboard.summary.reservations.CONFIRMED).toBe(1);
    expect(dashboard.body.dashboard.summary.capacity).toMatchObject({
      upcomingTotal: 6,
      upcomingReserved: 2,
      upcomingRemaining: 4,
    });
    expect(dashboard.body.dashboard.upcomingSessions).toHaveLength(1);

    const list = await request(app)
      .get(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/reservations?search=Reservation&page=1&pageSize=10&status=CONFIRMED',
      )
      .set(bearer(owner.token));
    expect(list.status).toBe(200);
    expect(() => organizationWorkspaceReservationListResponseSchema.parse(list.body)).not.toThrow();
    expect(list.body.reservations).toHaveLength(1);
    expect(list.body.pagination).toMatchObject({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    expect(list.body.reservations[0].user.email).toBe(owner.email);

    const reservationId = created.body.reservation.id as string;
    const detail = await request(app)
      .get('/api/v1/organizations/' + organizationId + '/workspace/reservations/' + reservationId)
      .set(bearer(owner.token));
    expect(detail.status).toBe(200);
    expect(() =>
      organizationWorkspaceReservationSchema.parse(detail.body.reservation),
    ).not.toThrow();
    expect(detail.body.reservation.id).toBe(reservationId);

    const participants = await request(app)
      .get(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/sessions/' +
          sessionId +
          '/participants?page=1&pageSize=10',
      )
      .set(bearer(owner.token));
    expect(participants.status).toBe(200);
    expect(() =>
      organizationWorkspaceReservationListResponseSchema.parse(participants.body),
    ).not.toThrow();
    expect(participants.body.reservations).toHaveLength(1);
    expect(participants.body.reservations[0].quantity).toBe(2);
  });

  it('enforces tenant isolation for organization dashboards and reservation details', async () => {
    const firstOwner = await register();
    const secondOwner = await register();
    const first = await createBookableSession(firstOwner.token, 3);
    const second = await createBookableSession(secondOwner.token, 3);
    const created = await createReservation(firstOwner.token, first.sessionId);
    expect(created.status).toBe(201);
    const reservationId = created.body.reservation.id as string;

    const foreignDashboard = await request(app)
      .get('/api/v1/organizations/' + first.organizationId + '/workspace/dashboard')
      .set(bearer(secondOwner.token));
    expect(foreignDashboard.status).toBe(404);

    const foreignReservation = await request(app)
      .get(
        '/api/v1/organizations/' +
          second.organizationId +
          '/workspace/reservations/' +
          reservationId,
      )
      .set(bearer(secondOwner.token));
    expect(foreignReservation.status).toBe(404);
  });

  it('allows staff attendance but restricts reservation cancellation to manager roles', async () => {
    const owner = await register();
    const { organizationId, sessionId } = await createBookableSession(owner.token, 4);
    const staff = await inviteMember(owner.token, organizationId, 'STAFF');
    const manager = await inviteMember(owner.token, organizationId, 'WORKSHOP_MANAGER');

    const created = await createReservation(owner.token, sessionId, 1);
    expect(created.status).toBe(201);
    const reservationId = created.body.reservation.id as string;

    const staffCancel = await request(app)
      .post(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/reservations/' +
          reservationId +
          '/cancel',
      )
      .set(bearer(staff.token));
    expect(staffCancel.status).toBe(403);

    const managerCancel = await request(app)
      .post(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/reservations/' +
          reservationId +
          '/cancel',
      )
      .set(bearer(manager.token));
    expect(managerCancel.status).toBe(200);
    expect(managerCancel.body.reservation.status).toBe('CANCELLED');
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(0);

    const nextReservation = await createReservation(owner.token, sessionId, 1);
    expect(nextReservation.status).toBe(201);
    const nextReservationId = nextReservation.body.reservation.id as string;

    const earlyAttendance = await request(app)
      .patch(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/reservations/' +
          nextReservationId +
          '/attendance',
      )
      .set(bearer(staff.token))
      .send({ status: 'ATTENDED' });
    expect(earlyAttendance.status).toBe(409);

    await prisma.session.update({
      where: { id: sessionId },
      data: {
        bookingOpensAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
        bookingClosesAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
        startsAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        endsAt: new Date(Date.now() - 60 * 60 * 1000),
      },
    });

    const attendance = await request(app)
      .patch(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/reservations/' +
          nextReservationId +
          '/attendance',
      )
      .set(bearer(staff.token))
      .send({ status: 'ATTENDED' });
    expect(attendance.status).toBe(200);
    expect(attendance.body.reservation.status).toBe('ATTENDED');
    const attendanceEvent = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateId: nextReservationId,
        eventType: 'reservation.attendance_recorded',
      },
    });
    expect(attendanceEvent.payload).toMatchObject({
      reference: attendance.body.reservation.reference,
      status: 'ATTENDED',
    });
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).reservedCount,
    ).toBe(1);

    const repeatedAttendance = await request(app)
      .patch(
        '/api/v1/organizations/' +
          organizationId +
          '/workspace/reservations/' +
          nextReservationId +
          '/attendance',
      )
      .set(bearer(staff.token))
      .send({ status: 'NO_SHOW' });
    expect(repeatedAttendance.status).toBe(409);
  });
});
