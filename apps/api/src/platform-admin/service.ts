import { AuthError } from '../auth/errors.js';
import type { PrismaClient } from '../generated/prisma/client.js';

type OrganizationStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
type UserStatus = 'ACTIVE' | 'SUSPENDED';

type ListInput<TStatus extends string> = {
  page: number;
  pageSize: number;
  q?: string | undefined;
  status?: TStatus | undefined;
};

function pagination(page: number, pageSize: number, total: number) {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  };
}

type PlatformAdminGrantReader = Pick<PrismaClient, 'platformAdminGrant'>;

export class PlatformAdminService {
  constructor(private readonly db: PrismaClient) {}

  private async assertActiveAdmin(reader: PlatformAdminGrantReader, userId: string): Promise<void> {
    const grant = await reader.platformAdminGrant.findFirst({
      where: {
        userId,
        status: 'ACTIVE',
        user: { is: { status: 'ACTIVE' } },
      },
      select: { id: true },
    });
    if (!grant) {
      throw new AuthError(
        403,
        'PLATFORM_ADMIN_REQUIRED',
        'An active platform administrator grant is required.',
      );
    }
  }

  async assertPlatformAdmin(userId: string): Promise<void> {
    await this.assertActiveAdmin(this.db, userId);
  }

  async listOrganizations(input: ListInput<OrganizationStatus>) {
    const where = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.q
        ? {
            OR: [
              { name: { contains: input.q, mode: 'insensitive' as const } },
              { slug: { contains: input.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.db.organization.count({ where }),
      this.db.organization.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        include: { _count: { select: { memberships: true, workshops: true, venues: true } } },
      }),
    ]);
    return {
      organizations: rows.map((organization) => ({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        status: organization.status,
        createdAt: organization.createdAt.toISOString(),
        updatedAt: organization.updatedAt.toISOString(),
        membershipsCount: organization._count.memberships,
        workshopsCount: organization._count.workshops,
        venuesCount: organization._count.venues,
      })),
      pagination: pagination(input.page, input.pageSize, total),
    };
  }

  async getOrganization(organizationId: string) {
    const organization = await this.db.organization.findUnique({
      where: { id: organizationId },
      include: { _count: { select: { memberships: true, workshops: true, venues: true } } },
    });
    if (!organization) {
      throw new AuthError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
    }
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      status: organization.status,
      createdAt: organization.createdAt.toISOString(),
      updatedAt: organization.updatedAt.toISOString(),
      membershipsCount: organization._count.memberships,
      workshopsCount: organization._count.workshops,
      venuesCount: organization._count.venues,
    };
  }

  async listUsers(input: ListInput<UserStatus>) {
    const where = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.q
        ? {
            OR: [
              { email: { contains: input.q, mode: 'insensitive' as const } },
              { displayName: { contains: input.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.db.user.count({ where }),
      this.db.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        select: {
          id: true,
          email: true,
          displayName: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
          platformAdminGrant: { select: { status: true } },
          _count: { select: { memberships: true, reservations: true } },
        },
      }),
    ]);
    return {
      users: rows.map((user) => ({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
        createdAt: user.createdAt.toISOString(),
        platformAdminStatus: user.platformAdminGrant?.status ?? null,
        membershipsCount: user._count.memberships,
        reservationsCount: user._count.reservations,
      })),
      pagination: pagination(input.page, input.pageSize, total),
    };
  }

  async getUser(userId: string) {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        platformAdminGrant: { select: { status: true } },
        _count: { select: { memberships: true, reservations: true } },
      },
    });
    if (!user) {
      throw new AuthError(404, 'USER_NOT_FOUND', 'The user was not found.');
    }
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      platformAdminStatus: user.platformAdminGrant?.status ?? null,
      membershipsCount: user._count.memberships,
      reservationsCount: user._count.reservations,
    };
  }

  async getMetrics() {
    const [organizationGroups, userGroups, platformAdmins, workshops, reservations] =
      await Promise.all([
        this.db.organization.groupBy({ by: ['status'], _count: { _all: true } }),
        this.db.user.groupBy({ by: ['status'], _count: { _all: true } }),
        this.db.platformAdminGrant.count({
          where: { status: 'ACTIVE', user: { is: { status: 'ACTIVE' } } },
        }),
        this.db.workshop.count(),
        this.db.reservation.count(),
      ]);
    const organizationCount = (status: OrganizationStatus) =>
      organizationGroups.find((group) => group.status === status)?._count._all ?? 0;
    const userCount = (status: UserStatus) =>
      userGroups.find((group) => group.status === status)?._count._all ?? 0;
    return {
      organizations: {
        total: organizationGroups.reduce((sum, group) => sum + group._count._all, 0),
        active: organizationCount('ACTIVE'),
        suspended: organizationCount('SUSPENDED'),
        archived: organizationCount('ARCHIVED'),
      },
      users: {
        total: userGroups.reduce((sum, group) => sum + group._count._all, 0),
        active: userCount('ACTIVE'),
        suspended: userCount('SUSPENDED'),
      },
      platformAdmins,
      workshops,
      reservations,
    };
  }

  async suspendOrganization(actorUserId: string, organizationId: string, reason: string) {
    return this.db.$transaction(async (tx) => {
      await this.assertActiveAdmin(tx, actorUserId);
      const current = await tx.organization.findUnique({ where: { id: organizationId } });
      if (!current) {
        throw new AuthError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
      }
      if (current.status !== 'ACTIVE') {
        throw new AuthError(
          409,
          'ORGANIZATION_NOT_ACTIVE',
          'Only active organizations can be suspended.',
        );
      }
      const changed = await tx.organization.updateMany({
        where: { id: organizationId, status: 'ACTIVE' },
        data: { status: 'SUSPENDED' },
      });
      if (changed.count !== 1) {
        throw new AuthError(
          409,
          'ORGANIZATION_STATE_CHANGED',
          'The organization state changed. Refresh and retry.',
        );
      }
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'PLATFORM_ORGANIZATION_SUSPENDED',
          targetType: 'ORGANIZATION',
          targetId: organizationId,
          metadata: { reason, previousStatus: current.status },
        },
      });
      return { id: organizationId, status: 'SUSPENDED' as const };
    });
  }

  async activateOrganization(actorUserId: string, organizationId: string, reason: string) {
    return this.db.$transaction(async (tx) => {
      await this.assertActiveAdmin(tx, actorUserId);
      const current = await tx.organization.findUnique({ where: { id: organizationId } });
      if (!current) {
        throw new AuthError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
      }
      if (current.status !== 'SUSPENDED') {
        throw new AuthError(
          409,
          'ORGANIZATION_NOT_SUSPENDED',
          'Only suspended organizations can be activated.',
        );
      }
      const changed = await tx.organization.updateMany({
        where: { id: organizationId, status: 'SUSPENDED' },
        data: { status: 'ACTIVE' },
      });
      if (changed.count !== 1) {
        throw new AuthError(
          409,
          'ORGANIZATION_STATE_CHANGED',
          'The organization state changed. Refresh and retry.',
        );
      }
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'PLATFORM_ORGANIZATION_ACTIVATED',
          targetType: 'ORGANIZATION',
          targetId: organizationId,
          metadata: { reason, previousStatus: current.status },
        },
      });
      return { id: organizationId, status: 'ACTIVE' as const };
    });
  }

  async suspendUser(actorUserId: string, targetUserId: string, reason: string) {
    if (actorUserId === targetUserId) {
      throw new AuthError(
        409,
        'CANNOT_SUSPEND_SELF',
        'A platform administrator cannot suspend their own account.',
      );
    }
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(20261228, 10)::text AS lock_acquired`;
      await this.assertActiveAdmin(tx, actorUserId);
      const current = await tx.user.findUnique({
        where: { id: targetUserId },
        include: { platformAdminGrant: true },
      });
      if (!current) {
        throw new AuthError(404, 'USER_NOT_FOUND', 'The user was not found.');
      }
      if (current.status !== 'ACTIVE') {
        throw new AuthError(409, 'USER_NOT_ACTIVE', 'Only active users can be suspended.');
      }

      if (current.platformAdminGrant?.status === 'ACTIVE') {
        const remainingAdmins = await tx.platformAdminGrant.count({
          where: {
            id: { not: current.platformAdminGrant.id },
            status: 'ACTIVE',
            user: { is: { status: 'ACTIVE' } },
          },
        });
        if (remainingAdmins === 0) {
          throw new AuthError(
            409,
            'LAST_PLATFORM_ADMIN',
            'The last active platform administrator cannot be suspended.',
          );
        }
      }

      const now = new Date();
      await tx.user.update({
        where: { id: targetUserId },
        data: { status: 'SUSPENDED' },
      });
      const revokedSessions = await tx.refreshSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: targetUserId, usedAt: null },
        data: { usedAt: now },
      });
      if (current.platformAdminGrant?.status === 'ACTIVE') {
        await tx.platformAdminGrant.update({
          where: { id: current.platformAdminGrant.id },
          data: { status: 'SUSPENDED', revokedAt: now },
        });
      }
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'PLATFORM_USER_SUSPENDED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: {
            reason,
            previousStatus: current.status,
            revokedSessionCount: revokedSessions.count,
            platformAdminGrantSuspended: current.platformAdminGrant?.status === 'ACTIVE',
          },
        },
      });
      return {
        id: targetUserId,
        status: 'SUSPENDED' as const,
        revokedSessionCount: revokedSessions.count,
      };
    });
  }

  async activateUser(actorUserId: string, targetUserId: string, reason: string) {
    return this.db.$transaction(async (tx) => {
      await this.assertActiveAdmin(tx, actorUserId);
      const current = await tx.user.findUnique({ where: { id: targetUserId } });
      if (!current) {
        throw new AuthError(404, 'USER_NOT_FOUND', 'The user was not found.');
      }
      if (current.status !== 'SUSPENDED') {
        throw new AuthError(409, 'USER_NOT_SUSPENDED', 'Only suspended users can be activated.');
      }
      const changed = await tx.user.updateMany({
        where: { id: targetUserId, status: 'SUSPENDED' },
        data: { status: 'ACTIVE' },
      });
      if (changed.count !== 1) {
        throw new AuthError(
          409,
          'USER_STATE_CHANGED',
          'The user state changed. Refresh and retry.',
        );
      }
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'PLATFORM_USER_ACTIVATED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: { reason, previousStatus: current.status },
        },
      });
      return { id: targetUserId, status: 'ACTIVE' as const };
    });
  }
}
