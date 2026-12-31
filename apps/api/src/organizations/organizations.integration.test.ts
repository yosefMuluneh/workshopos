import { randomUUID } from 'node:crypto';

import { decryptToken } from '../auth/crypto.js';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { prisma } from '../db/client.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import { AuthService } from '../auth/service.js';
import { OrganizationService } from './service.js';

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
const organizationService = new OrganizationService(
  prisma,
  Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
);
const app = createApp({
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
  corsOrigin: env.CORS_ORIGIN,
  authService,
  organizationService,
  authRateLimiters: passThrough,
});

const testEmails: string[] = [];
const organizationIds: string[] = [];
const password = 'correct-horse-battery-staple-42';

async function register() {
  const email = 'org-test-' + randomUUID() + '@example.test';
  testEmails.push(email);
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', env.CORS_ORIGIN)
    .send({ email, password, displayName: 'Organization Test' });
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

describe.sequential('organization API integration', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (organizationIds.length > 0) {
      await prisma.organizationInvitation.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.outboxEvent.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    }
    if (testEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: testEmails } },
        select: { id: true },
      });
      const userIds = users.map(({ id }) => id);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } });
        await prisma.refreshSession.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('creates an organization and automatically grants its creator ownership', async () => {
    const owner = await register();
    const response = await request(app)
      .post('/api/v1/organizations')
      .set(bearer(owner.token))
      .send({ name: 'Northstar Workshops', timezone: 'Africa/Addis_Ababa' });

    expect(response.status).toBe(201);
    expect(response.body.organization).toMatchObject({
      name: 'Northstar Workshops',
      slug: 'northstar-workshops',
      timezone: 'Africa/Addis_Ababa',
      role: 'OWNER',
    });
    organizationIds.push(response.body.organization.id as string);

    const memberships = await prisma.organizationMembership.findMany({
      where: { organizationId: response.body.organization.id },
    });
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({ userId: owner.userId, role: 'OWNER', status: 'ACTIVE' });
  });

  it('does not disclose an organization to a non-member', async () => {
    const owner = await register();
    const outsider = await register();
    const created = await request(app)
      .post('/api/v1/organizations')
      .set(bearer(owner.token))
      .send({ name: 'Private Workshop Group' });
    expect(created.status).toBe(201);
    const organizationId = created.body.organization.id as string;
    organizationIds.push(organizationId);

    const response = await request(app)
      .get('/api/v1/organizations/' + organizationId)
      .set(bearer(outsider.token));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('ORGANIZATION_NOT_FOUND');
  });

  it('allows an invited user to join only with the invited account email', async () => {
    const owner = await register();
    const invitee = await register();
    const outsider = await register();
    const created = await request(app)
      .post('/api/v1/organizations')
      .set(bearer(owner.token))
      .send({ name: 'Invitation Test Group' });
    const organizationId = created.body.organization.id as string;
    organizationIds.push(organizationId);

    const invitation = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/invitations')
      .set(bearer(owner.token))
      .send({ email: invitee.email, role: 'STAFF' });
    expect(invitation.status).toBe(201);
    expect(invitation.body.token).toBeTruthy();

    const invitationEvent = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        organizationId,
        aggregateId: invitation.body.invitation.id as string,
        eventType: 'organization.invitation.created',
      },
    });
    const invitationPayload = invitationEvent.payload as {
      email: string;
      tokenCiphertext: string;
      tokenNonce: string;
      tokenTag: string;
    };
    expect(invitationPayload.email).toBe(invitee.email);
    expect(invitationPayload.tokenCiphertext).not.toBe(invitation.body.token);
    expect(
      decryptToken(
        {
          ciphertext: invitationPayload.tokenCiphertext,
          nonce: invitationPayload.tokenNonce,
          tag: invitationPayload.tokenTag,
        },
        Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
      ),
    ).toBe(invitation.body.token);

    const mismatchedAccount = await request(app)
      .post('/api/v1/organizations/invitations/accept')
      .set(bearer(outsider.token))
      .send({ token: invitation.body.token });
    expect(mismatchedAccount.status).toBe(403);
    expect(mismatchedAccount.body.error.code).toBe('INVITATION_EMAIL_MISMATCH');

    const accepted = await request(app)
      .post('/api/v1/organizations/invitations/accept')
      .set(bearer(invitee.token))
      .send({ token: invitation.body.token });
    expect(accepted.status).toBe(200);
    expect(accepted.body.membership).toMatchObject({
      organizationId,
      organizationName: 'Invitation Test Group',
      role: 'STAFF',
    });

    const membership = await prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId: invitee.userId } },
    });
    expect(membership).toMatchObject({ role: 'STAFF', status: 'ACTIVE' });

    const replay = await request(app)
      .post('/api/v1/organizations/invitations/accept')
      .set(bearer(invitee.token))
      .send({ token: invitation.body.token });
    expect(replay.status).toBe(400);
  });

  it('prevents non-owners from managing invitations and protects the owner role', async () => {
    const owner = await register();
    const member = await register();
    const created = await request(app)
      .post('/api/v1/organizations')
      .set(bearer(owner.token))
      .send({ name: 'Role Boundary Group' });
    const organizationId = created.body.organization.id as string;
    organizationIds.push(organizationId);

    await prisma.organizationMembership.create({
      data: { organizationId, userId: member.userId, role: 'ADMIN' },
    });
    const memberLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', env.CORS_ORIGIN)
      .send({ email: member.email, password });
    expect(memberLogin.status).toBe(200);

    const denied = await request(app)
      .post('/api/v1/organizations/' + organizationId + '/invitations')
      .set(bearer(memberLogin.body.accessToken as string))
      .send({ email: 'new-person@example.test', role: 'STAFF' });
    expect(denied.status).toBe(403);

    const ownerMembership = await prisma.organizationMembership.findFirstOrThrow({
      where: { organizationId, userId: owner.userId },
    });
    const protectedOwner = await request(app)
      .patch('/api/v1/organizations/' + organizationId + '/members/' + ownerMembership.id)
      .set(bearer(owner.token))
      .send({ role: 'ADMIN' });
    expect(protectedOwner.status).toBe(409);
    expect(protectedOwner.body.error.code).toBe('OWNER_PROTECTED');
  });

  it('scopes the organization list to the authenticated user', async () => {
    const first = await register();
    const second = await register();
    const created = await request(app)
      .post('/api/v1/organizations')
      .set(bearer(first.token))
      .send({ name: 'Only My Organization' });
    organizationIds.push(created.body.organization.id as string);

    const firstList = await request(app).get('/api/v1/organizations').set(bearer(first.token));
    const secondList = await request(app).get('/api/v1/organizations').set(bearer(second.token));

    expect(firstList.body.organizations.map((item: { id: string }) => item.id)).toContain(
      created.body.organization.id,
    );
    expect(secondList.body.organizations).toHaveLength(0);
  });
});
