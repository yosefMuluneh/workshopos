import { createOpaqueToken, encryptToken, hashOpaqueToken } from '../auth/crypto.js';
import { AuthError } from '../auth/errors.js';
import type { PrismaClient } from '../generated/prisma/client.js';

export type OrganizationRole = 'OWNER' | 'ADMIN' | 'WORKSHOP_MANAGER' | 'STAFF';

type OrganizationInput = {
  name: string;
  slug?: string;
  description?: string | null;
  timezone?: string;
};

type OrganizationUpdate = {
  name?: string;
  description?: string | null;
  timezone?: string;
};

const permissions: Record<OrganizationRole, ReadonlySet<string>> = {
  OWNER: new Set([
    'organization:read',
    'organization:update',
    'members:read',
    'members:manage',
    'invitations:manage',
  ]),
  ADMIN: new Set(['organization:read']),
  WORKSHOP_MANAGER: new Set(['organization:read']),
  STAFF: new Set(['organization:read']),
};

function assertTimezone(timezone: string | undefined): void {
  if (!timezone) return;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  } catch {
    throw new AuthError(400, 'INVALID_TIMEZONE', 'The timezone must be a valid IANA timezone.');
  }
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .trim()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function isUniqueConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

export class OrganizationService {
  constructor(
    private readonly db: PrismaClient,
    private readonly tokenEncryptionKey: Buffer,
  ) {}

  private async membership(userId: string, organizationId: string) {
    const membership = await this.db.organizationMembership.findFirst({
      where: {
        userId,
        organizationId,
        status: 'ACTIVE',
        organization: { is: { status: 'ACTIVE' } },
      },
      include: { organization: true },
    });

    if (!membership) {
      throw new AuthError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
    }
    return membership;
  }

  private async authorize(userId: string, organizationId: string, permission: string) {
    const membership = await this.membership(userId, organizationId);
    if (!permissions[membership.role as OrganizationRole]?.has(permission)) {
      throw new AuthError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    }
    return membership;
  }

  async create(userId: string, input: OrganizationInput) {
    assertTimezone(input.timezone);
    const slug = slugify(input.slug || input.name);
    if (!slug) {
      throw new AuthError(
        400,
        'VALIDATION_ERROR',
        'The organization name must produce a valid slug.',
      );
    }

    try {
      return await this.db.$transaction(async (tx) => {
        const organization = await tx.organization.create({
          data: {
            name: input.name.trim(),
            slug,
            description: input.description?.trim() || null,
            timezone: input.timezone || 'UTC',
          },
        });
        await tx.organizationMembership.create({
          data: { organizationId: organization.id, userId, role: 'OWNER' },
        });
        await tx.auditLog.create({
          data: {
            organizationId: organization.id,
            actorUserId: userId,
            action: 'ORGANIZATION_CREATED',
            targetType: 'ORGANIZATION',
            targetId: organization.id,
          },
        });
        return { ...organization, role: 'OWNER' as const };
      });
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new AuthError(
          409,
          'ORGANIZATION_SLUG_TAKEN',
          'An organization with that slug already exists.',
        );
      }
      throw error;
    }
  }

  async listForUser(userId: string) {
    const memberships = await this.db.organizationMembership.findMany({
      where: { userId, status: 'ACTIVE', organization: { is: { status: 'ACTIVE' } } },
      include: { organization: true },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map(({ organization, role, createdAt }) => ({
      ...organization,
      role,
      joinedAt: createdAt,
    }));
  }

  async get(userId: string, organizationId: string) {
    const membership = await this.authorize(userId, organizationId, 'organization:read');
    return { ...membership.organization, role: membership.role };
  }

  async update(userId: string, organizationId: string, input: OrganizationUpdate) {
    assertTimezone(input.timezone);
    await this.authorize(userId, organizationId, 'organization:update');
    const updated = await this.db.$transaction(async (tx) => {
      const organization = await tx.organization.update({
        where: { id: organizationId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'ORGANIZATION_UPDATED',
          targetType: 'ORGANIZATION',
          targetId: organizationId,
          metadata: { fields: Object.keys(input) },
        },
      });
      return organization;
    });
    return updated;
  }

  async listMembers(userId: string, organizationId: string) {
    await this.authorize(userId, organizationId, 'members:read');
    return this.db.organizationMembership.findMany({
      where: { organizationId, status: 'ACTIVE' },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        role: true,
        status: true,
        createdAt: true,
        user: { select: { id: true, email: true, displayName: true } },
      },
    });
  }

  async changeMemberRole(
    actorUserId: string,
    organizationId: string,
    membershipId: string,
    role: Exclude<OrganizationRole, 'OWNER'>,
  ) {
    await this.authorize(actorUserId, organizationId, 'members:manage');
    const target = await this.db.organizationMembership.findFirst({
      where: { id: membershipId, organizationId, status: 'ACTIVE' },
    });
    if (!target) {
      throw new AuthError(404, 'MEMBERSHIP_NOT_FOUND', 'The membership was not found.');
    }
    if (target.role === 'OWNER') {
      throw new AuthError(
        409,
        'OWNER_PROTECTED',
        'Ownership cannot be changed through member role updates.',
      );
    }

    return this.db.$transaction(async (tx) => {
      const updated = await tx.organizationMembership.update({
        where: { id: membershipId },
        data: { role },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'ORGANIZATION_MEMBER_ROLE_CHANGED',
          targetType: 'ORGANIZATION_MEMBERSHIP',
          targetId: membershipId,
          metadata: { previousRole: target.role, role },
        },
      });
      return updated;
    });
  }

  async removeMember(actorUserId: string, organizationId: string, membershipId: string) {
    await this.authorize(actorUserId, organizationId, 'members:manage');
    const target = await this.db.organizationMembership.findFirst({
      where: { id: membershipId, organizationId, status: 'ACTIVE' },
    });
    if (!target) {
      throw new AuthError(404, 'MEMBERSHIP_NOT_FOUND', 'The membership was not found.');
    }
    if (target.role === 'OWNER') {
      throw new AuthError(409, 'OWNER_PROTECTED', 'The organization owner cannot be removed.');
    }

    await this.db.$transaction(async (tx) => {
      await tx.organizationMembership.update({
        where: { id: membershipId },
        data: { status: 'SUSPENDED' },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'ORGANIZATION_MEMBER_REMOVED',
          targetType: 'ORGANIZATION_MEMBERSHIP',
          targetId: membershipId,
        },
      });
    });
  }

  async createInvitation(
    actorUserId: string,
    organizationId: string,
    emailInput: string,
    role: Exclude<OrganizationRole, 'OWNER'>,
  ) {
    const membership = await this.authorize(actorUserId, organizationId, 'invitations:manage');
    const email = emailInput.trim().toLowerCase();
    const existingUser = await this.db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingUser) {
      const existingMembership = await this.db.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId, userId: existingUser.id } },
      });
      if (existingMembership?.status === 'ACTIVE') {
        throw new AuthError(
          409,
          'ALREADY_A_MEMBER',
          'This user is already an active organization member.',
        );
      }
    }

    const token = createOpaqueToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const encryptedToken = encryptToken(token, this.tokenEncryptionKey);
    const invitation = await this.db.$transaction(async (tx) => {
      await tx.organizationInvitation.updateMany({
        where: { organizationId, email, status: 'PENDING' },
        data: { status: 'REVOKED' },
      });
      const created = await tx.organizationInvitation.create({
        data: {
          organizationId,
          email,
          role,
          tokenHash: hashOpaqueToken(token),
          invitedById: actorUserId,
          expiresAt,
        },
        select: {
          id: true,
          organizationId: true,
          email: true,
          role: true,
          status: true,
          expiresAt: true,
          createdAt: true,
        },
      });
      await tx.outboxEvent.create({
        data: {
          organizationId,
          eventType: 'organization.invitation.created',
          aggregateType: 'ORGANIZATION_INVITATION',
          aggregateId: created.id,
          payload: {
            email,
            role,
            organizationName: membership.organization.name,
            expiresAt: expiresAt.toISOString(),
            tokenCiphertext: encryptedToken.ciphertext,
            tokenNonce: encryptedToken.nonce,
            tokenTag: encryptedToken.tag,
          },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'ORGANIZATION_INVITATION_CREATED',
          targetType: 'ORGANIZATION_INVITATION',
          targetId: created.id,
          metadata: { email, role, expiresAt: expiresAt.toISOString() },
        },
      });
      return created;
    });
    // The raw token is returned once; only its hash is persisted. M9 adds email delivery.
    return { invitation, token };
  }

  async listInvitations(userId: string, organizationId: string) {
    await this.authorize(userId, organizationId, 'invitations:manage');
    return this.db.organizationInvitation.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
        invitedBy: { select: { id: true, displayName: true, email: true } },
      },
    });
  }

  async revokeInvitation(userId: string, organizationId: string, invitationId: string) {
    await this.authorize(userId, organizationId, 'invitations:manage');
    await this.db.$transaction(async (tx) => {
      const result = await tx.organizationInvitation.updateMany({
        where: { id: invitationId, organizationId, status: 'PENDING' },
        data: { status: 'REVOKED' },
      });
      if (result.count !== 1) {
        throw new AuthError(404, 'INVITATION_NOT_FOUND', 'The pending invitation was not found.');
      }
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'ORGANIZATION_INVITATION_REVOKED',
          targetType: 'ORGANIZATION_INVITATION',
          targetId: invitationId,
        },
      });
    });
  }

  async listPendingInvitationsForUser(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) throw new AuthError(404, 'USER_NOT_FOUND', 'The user was not found.');
    return this.db.organizationInvitation.findMany({
      where: {
        email: user.email.toLowerCase(),
        status: 'PENDING',
        expiresAt: { gt: new Date() },
        organization: { is: { status: 'ACTIVE' } },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        organization: { select: { id: true, name: true, slug: true } },
        invitedBy: { select: { displayName: true } },
      },
    });
  }

  async respondToInvitation(userId: string, invitationId: string, decision: 'ACCEPT' | 'DECLINE') {
    return this.db.$transaction(async (tx) => {
      const initial = await tx.organizationInvitation.findUnique({
        where: { id: invitationId },
        select: { id: true },
      });
      if (!initial) {
        throw new AuthError(404, 'INVITATION_NOT_FOUND', 'The invitation was not found.');
      }
      await tx.$queryRaw`SELECT id FROM organization_invitations WHERE id = ${initial.id} FOR UPDATE`;
      const invitation = await tx.organizationInvitation.findUnique({
        where: { id: invitationId },
        include: { organization: true },
      });
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user || !invitation || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
        throw new AuthError(404, 'INVITATION_NOT_FOUND', 'The invitation was not found.');
      }
      if (
        invitation.status !== 'PENDING' ||
        invitation.expiresAt <= new Date() ||
        invitation.organization.status !== 'ACTIVE'
      ) {
        throw new AuthError(
          409,
          'INVITATION_UNAVAILABLE',
          'This invitation is no longer available.',
        );
      }

      if (decision === 'ACCEPT') {
        const existing = await tx.organizationMembership.findUnique({
          where: {
            organizationId_userId: { organizationId: invitation.organizationId, userId },
          },
        });
        if (existing?.status === 'ACTIVE') {
          throw new AuthError(
            409,
            'ALREADY_A_MEMBER',
            'You are already an active organization member.',
          );
        }
        if (existing) {
          await tx.organizationMembership.update({
            where: { id: existing.id },
            data: { status: 'ACTIVE', role: invitation.role },
          });
        } else {
          await tx.organizationMembership.create({
            data: { organizationId: invitation.organizationId, userId, role: invitation.role },
          });
        }
      }

      const claimed = await tx.organizationInvitation.updateMany({
        where: { id: invitation.id, status: 'PENDING', expiresAt: { gt: new Date() } },
        data:
          decision === 'ACCEPT'
            ? { status: 'ACCEPTED', acceptedAt: new Date() }
            : { status: 'DECLINED' },
      });
      if (claimed.count !== 1) {
        throw new AuthError(
          409,
          'INVITATION_UNAVAILABLE',
          'This invitation is no longer available.',
        );
      }
      await tx.auditLog.create({
        data: {
          organizationId: invitation.organizationId,
          actorUserId: userId,
          action:
            decision === 'ACCEPT'
              ? 'ORGANIZATION_INVITATION_ACCEPTED'
              : 'ORGANIZATION_INVITATION_DECLINED',
          targetType: 'ORGANIZATION_INVITATION',
          targetId: invitation.id,
        },
      });
      return {
        organizationId: invitation.organizationId,
        organizationName: invitation.organization.name,
        role: invitation.role,
        status: decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
      };
    });
  }

  async acceptInvitation(userId: string, token: string) {
    const tokenHash = hashOpaqueToken(token);
    return this.db.$transaction(async (tx) => {
      const initialInvitation = await tx.organizationInvitation.findUnique({
        where: { tokenHash },
        select: { id: true },
      });
      if (!initialInvitation) {
        throw new AuthError(
          400,
          'INVALID_INVITATION',
          'The invitation is invalid, expired, or no longer available.',
        );
      }
      await tx.$queryRaw`SELECT id FROM organization_invitations WHERE id = ${initialInvitation.id} FOR UPDATE`;
      const invitation = await tx.organizationInvitation.findUnique({
        where: { tokenHash },
        include: { organization: true },
      });
      if (
        !invitation ||
        invitation.status !== 'PENDING' ||
        invitation.expiresAt <= new Date() ||
        invitation.organization.status !== 'ACTIVE'
      ) {
        throw new AuthError(
          400,
          'INVALID_INVITATION',
          'The invitation is invalid, expired, or no longer available.',
        );
      }

      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
        throw new AuthError(
          403,
          'INVITATION_EMAIL_MISMATCH',
          'Sign in with the email address that received this invitation.',
        );
      }

      const existing = await tx.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId,
          },
        },
      });
      if (existing?.status === 'ACTIVE') {
        throw new AuthError(
          409,
          'ALREADY_A_MEMBER',
          'You are already an active organization member.',
        );
      }

      if (existing) {
        await tx.organizationMembership.update({
          where: { id: existing.id },
          data: { status: 'ACTIVE', role: invitation.role },
        });
      } else {
        await tx.organizationMembership.create({
          data: {
            organizationId: invitation.organizationId,
            userId,
            role: invitation.role,
          },
        });
      }

      const claimed = await tx.organizationInvitation.updateMany({
        where: { id: invitation.id, status: 'PENDING', expiresAt: { gt: new Date() } },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new AuthError(
          409,
          'INVITATION_ALREADY_USED',
          'This invitation has already been used.',
        );
      }

      await tx.auditLog.create({
        data: {
          organizationId: invitation.organizationId,
          actorUserId: userId,
          action: 'ORGANIZATION_INVITATION_ACCEPTED',
          targetType: 'ORGANIZATION_INVITATION',
          targetId: invitation.id,
        },
      });
      return {
        organizationId: invitation.organizationId,
        organizationName: invitation.organization.name,
        role: invitation.role,
      };
    });
  }
}
