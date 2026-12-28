import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AuthService } from '../auth/service.js';
import { env } from '../config/env.js';
import { prisma } from '../db/client.js';
import { createApp } from '../app.js';
import { WorkshopOperationsService } from '../operations/service.js';
import { PlatformAdminService } from './service.js';

const authService = new AuthService(prisma, {
  accessTokenSecret: env.AUTH_ACCESS_TOKEN_SECRET,
  accessTokenTtlSeconds: env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
  refreshTokenTtlDays: env.AUTH_REFRESH_TOKEN_TTL_DAYS,
  passwordResetTtlMinutes: env.AUTH_PASSWORD_RESET_TTL_MINUTES,
  tokenEncryptionKey: Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
});
const platformAdminService = new PlatformAdminService(prisma);
const app = createApp({
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
  authService,
  operationsService: new WorkshopOperationsService(prisma),
  platformAdminService,
});

const password = 'correct-horse-battery-staple-42';
const emails: string[] = [];
const userIds: string[] = [];
const organizationIds: string[] = [];

async function register() {
  const email = 'platform-admin-' + randomUUID() + '@example.test';
  emails.push(email);
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({ email, password, displayName: 'Platform Admin Test' });
  expect(response.status).toBe(201);
  const userId = response.body.user.id as string;
  userIds.push(userId);
  return { userId, email, token: response.body.accessToken as string };
}

async function createOrganization(ownerId: string) {
  const suffix = randomUUID().slice(0, 8);
  const organization = await prisma.organization.create({
    data: {
      name: 'Platform Admin Organization ' + suffix,
      slug: 'platform-admin-' + suffix,
      memberships: { create: { userId: ownerId, role: 'OWNER' } },
    },
  });
  organizationIds.push(organization.id);
  return organization;
}

function bearer(token: string) {
  return { Authorization: 'Bearer ' + token };
}

describe.sequential('platform administration API integration', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (organizationIds.length) {
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.auditLog.deleteMany({ where: { targetId: { in: organizationIds } } });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    }
    if (userIds.length) {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [{ actorUserId: { in: userIds } }, { targetId: { in: userIds } }],
        },
      });
      await prisma.platformAdminGrant.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.passwordResetToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.refreshSession.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it('keeps platform access separate from organization ownership and returns persisted metrics', async () => {
    const owner = await register();
    const organization = await createOrganization(owner.userId);
    const denied = await request(app).get('/api/v1/platform/metrics').set(bearer(owner.token));
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('PLATFORM_ADMIN_REQUIRED');

    const administrator = await register();
    await prisma.platformAdminGrant.create({ data: { userId: administrator.userId } });

    const metrics = await request(app)
      .get('/api/v1/platform/metrics')
      .set(bearer(administrator.token));
    expect(metrics.status).toBe(200);
    expect(metrics.body.organizations.total).toBeGreaterThanOrEqual(1);
    expect(metrics.body.users.total).toBeGreaterThanOrEqual(2);
    expect(metrics.body.platformAdmins).toBeGreaterThanOrEqual(1);

    const search = await request(app)
      .get('/api/v1/platform/organizations?q=' + encodeURIComponent(organization.slug))
      .set(bearer(administrator.token));
    expect(search.status).toBe(200);
    expect(search.body.organizations).toHaveLength(1);
    expect(search.body.organizations[0]).toMatchObject({
      id: organization.id,
      status: 'ACTIVE',
      membershipsCount: 1,
    });
    expect(search.body.pagination.total).toBe(1);
  });

  it('suspends and reactivates organizations with reasoned audit records', async () => {
    const owner = await register();
    const administrator = await register();
    const organization = await createOrganization(owner.userId);
    await prisma.platformAdminGrant.create({ data: { userId: administrator.userId } });

    const invalidReason = await request(app)
      .post('/api/v1/platform/organizations/' + organization.id + '/suspend')
      .set(bearer(administrator.token))
      .send({ reason: 'short' });
    expect(invalidReason.status).toBe(400);

    const suspended = await request(app)
      .post('/api/v1/platform/organizations/' + organization.id + '/suspend')
      .set(bearer(administrator.token))
      .send({ reason: 'Policy review requires temporary suspension.' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.organization.status).toBe('SUSPENDED');

    const ownerOperations = await request(app)
      .get('/api/v1/organizations/' + organization.id + '/workshops')
      .set(bearer(owner.token));
    expect(ownerOperations.status).toBe(404);

    const activated = await request(app)
      .post('/api/v1/platform/organizations/' + organization.id + '/activate')
      .set(bearer(administrator.token))
      .send({ reason: 'Review completed; organization is cleared to resume.' });
    expect(activated.status).toBe(200);
    expect(activated.body.organization.status).toBe('ACTIVE');

    const ownerOperationsAfterActivation = await request(app)
      .get('/api/v1/organizations/' + organization.id + '/workshops')
      .set(bearer(owner.token));
    expect(ownerOperationsAfterActivation.status).toBe(200);

    const audit = await prisma.auditLog.findMany({
      where: {
        targetId: organization.id,
        action: {
          in: ['PLATFORM_ORGANIZATION_SUSPENDED', 'PLATFORM_ORGANIZATION_ACTIVATED'],
        },
      },
      orderBy: { action: 'asc' },
    });
    expect(audit).toHaveLength(2);
    expect(audit.every((entry) => entry.organizationId === null)).toBe(true);
    expect(audit.every((entry) => Boolean((entry.metadata as { reason?: string }).reason))).toBe(
      true,
    );
  });

  it('suspends users, revokes sessions, and requires a fresh login after reactivation', async () => {
    const administrator = await register();
    const target = await register();
    await prisma.platformAdminGrant.create({ data: { userId: administrator.userId } });

    const suspended = await request(app)
      .post('/api/v1/platform/users/' + target.userId + '/suspend')
      .set(bearer(administrator.token))
      .send({ reason: 'Account review confirmed a policy violation.' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.user).toMatchObject({
      id: target.userId,
      status: 'SUSPENDED',
      revokedSessionCount: 1,
    });

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: target.userId },
      select: { status: true },
    });
    expect(stored.status).toBe('SUSPENDED');
    const session = await prisma.refreshSession.findFirstOrThrow({
      where: { userId: target.userId },
    });
    expect(session.revokedAt).toBeInstanceOf(Date);

    const oldAccessToken = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(target.token));
    expect(oldAccessToken.status).toBe(401);

    const activated = await request(app)
      .post('/api/v1/platform/users/' + target.userId + '/activate')
      .set(bearer(administrator.token))
      .send({ reason: 'Account review completed and access is restored.' });
    expect(activated.status).toBe(200);
    expect(activated.body.user.status).toBe('ACTIVE');

    const oldTokenAfterActivation = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(target.token));
    expect(oldTokenAfterActivation.status).toBe(401);

    const freshLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: target.email, password });
    expect(freshLogin.status).toBe(200);
    const currentUser = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(freshLogin.body.accessToken as string));
    expect(currentUser.status).toBe(200);
  });

  it('prevents self-suspension and denies unauthenticated platform requests', async () => {
    const administrator = await register();
    await prisma.platformAdminGrant.create({ data: { userId: administrator.userId } });

    const unauthenticated = await request(app).get('/api/v1/platform/users');
    expect(unauthenticated.status).toBe(401);

    const selfSuspension = await request(app)
      .post('/api/v1/platform/users/' + administrator.userId + '/suspend')
      .set(bearer(administrator.token))
      .send({ reason: 'Security review requested by operator.' });
    expect(selfSuspension.status).toBe(409);
    expect(selfSuspension.body.error.code).toBe('CANNOT_SUSPEND_SELF');
  });


  it('serializes concurrent administrator suspensions so one active platform admin remains', async () => {
    const first = await register();
    const second = await register();
    await prisma.platformAdminGrant.createMany({
      data: [{ userId: first.userId }, { userId: second.userId }],
    });

    const outcomes = await Promise.allSettled([
      platformAdminService.suspendUser(
        first.userId,
        second.userId,
        'Concurrent security review requires account suspension.',
      ),
      platformAdminService.suspendUser(
        second.userId,
        first.userId,
        'Concurrent security review requires account suspension.',
      ),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    const rejected = outcomes.find((outcome) => outcome.status === 'rejected');
    expect(rejected?.status).toBe('rejected');
    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toMatchObject({ code: 'PLATFORM_ADMIN_REQUIRED' });
    }

    const activeAdmins = await prisma.platformAdminGrant.count({
      where: { status: 'ACTIVE', user: { is: { status: 'ACTIVE' } } },
    });
    expect(activeAdmins).toBeGreaterThanOrEqual(1);
  });
});
