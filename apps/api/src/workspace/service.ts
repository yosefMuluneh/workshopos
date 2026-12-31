import { AuthError } from '../auth/errors.js';
import type { PrismaClient } from '../generated/prisma/client.js';

export type WorkspaceReservationStatus =
  'CONFIRMED' | 'CANCELLED' | 'ATTENDED' | 'NO_SHOW' | 'EXPIRED';

export type WorkspaceReservationListInput = {
  page: number;
  pageSize: number;
  status?: WorkspaceReservationStatus | undefined;
  sessionId?: string | undefined;
  search?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
};

export type AttendanceStatus = 'ATTENDED' | 'NO_SHOW';

type OrganizationRole = 'OWNER' | 'ADMIN' | 'WORKSHOP_MANAGER' | 'STAFF';

const canReadWorkspace = new Set<OrganizationRole>(['OWNER', 'ADMIN', 'WORKSHOP_MANAGER', 'STAFF']);
const canManageReservations = new Set<OrganizationRole>(['OWNER', 'ADMIN', 'WORKSHOP_MANAGER']);
const canManageAttendance = new Set<OrganizationRole>([
  'OWNER',
  'ADMIN',
  'WORKSHOP_MANAGER',
  'STAFF',
]);

const reservationSelect = {
  id: true,
  reference: true,
  quantity: true,
  status: true,
  createdAt: true,
  cancelledAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
  session: {
    select: {
      id: true,
      title: true,
      startsAt: true,
      endsAt: true,
      status: true,
      workshop: {
        select: {
          id: true,
          title: true,
          slug: true,
        },
      },
      venue: {
        select: {
          name: true,
          timezone: true,
        },
      },
    },
  },
} as const;

export class OrganizationWorkspaceService {
  constructor(private readonly db: PrismaClient) {}

  private async authorize(
    userId: string,
    organizationId: string,
    action: 'read' | 'cancel' | 'attendance',
  ) {
    const membership = await this.db.organizationMembership.findFirst({
      where: {
        userId,
        organizationId,
        status: 'ACTIVE',
        organization: { is: { status: 'ACTIVE' } },
      },
      select: { role: true },
    });

    if (!membership) {
      throw new AuthError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
    }

    const role = membership.role as OrganizationRole;
    const allowed =
      action === 'read'
        ? canReadWorkspace.has(role)
        : action === 'cancel'
          ? canManageReservations.has(role)
          : canManageAttendance.has(role);

    if (!allowed) {
      throw new AuthError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    }
  }

  async getDashboard(userId: string, organizationId: string) {
    await this.authorize(userId, organizationId, 'read');
    const now = new Date();
    const upcomingWhere = {
      organizationId,
      status: 'SCHEDULED' as const,
      startsAt: { gt: now },
    };

    const [
      workshopGroups,
      sessionGroups,
      upcomingSessionCount,
      reservationGroups,
      upcomingCapacity,
      upcomingSessions,
    ] = await Promise.all([
      this.db.workshop.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.db.session.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.db.session.count({ where: upcomingWhere }),
      this.db.reservation.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.db.session.aggregate({
        where: upcomingWhere,
        _sum: { capacity: true, reservedCount: true },
      }),
      this.db.session.findMany({
        where: upcomingWhere,
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: 6,
        select: {
          id: true,
          title: true,
          startsAt: true,
          endsAt: true,
          capacity: true,
          reservedCount: true,
          workshop: { select: { id: true, title: true, slug: true } },
          venue: { select: { name: true, timezone: true } },
        },
      }),
    ]);

    const workshops: Record<'DRAFT' | 'PUBLISHED' | 'ARCHIVED', number> = {
      DRAFT: 0,
      PUBLISHED: 0,
      ARCHIVED: 0,
    };
    for (const group of workshopGroups) workshops[group.status] = group._count._all;

    const sessions: Record<'SCHEDULED' | 'CANCELLED' | 'COMPLETED', number> = {
      SCHEDULED: 0,
      CANCELLED: 0,
      COMPLETED: 0,
    };
    for (const group of sessionGroups) sessions[group.status] = group._count._all;

    const reservations: Record<WorkspaceReservationStatus, number> = {
      CONFIRMED: 0,
      CANCELLED: 0,
      ATTENDED: 0,
      NO_SHOW: 0,
      EXPIRED: 0,
    };
    for (const group of reservationGroups) reservations[group.status] = group._count._all;

    const upcomingTotal = upcomingCapacity._sum.capacity ?? 0;
    const upcomingReserved = upcomingCapacity._sum.reservedCount ?? 0;

    return {
      generatedAt: now.toISOString(),
      summary: {
        workshops: {
          total: Object.values(workshops).reduce((total, count) => total + count, 0),
          ...workshops,
        },
        sessions: {
          total: Object.values(sessions).reduce((total, count) => total + count, 0),
          ...sessions,
          upcoming: upcomingSessionCount,
        },
        reservations: {
          total: Object.values(reservations).reduce((total, count) => total + count, 0),
          ...reservations,
        },
        capacity: {
          upcomingTotal,
          upcomingReserved,
          upcomingRemaining: Math.max(0, upcomingTotal - upcomingReserved),
        },
      },
      upcomingSessions,
    };
  }

  async listReservations(
    userId: string,
    organizationId: string,
    input: WorkspaceReservationListInput,
  ) {
    await this.authorize(userId, organizationId, 'read');

    const where = {
      organizationId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      ...(input.search
        ? {
            user: {
              is: {
                OR: [
                  { displayName: { contains: input.search, mode: 'insensitive' as const } },
                  { email: { contains: input.search, mode: 'insensitive' as const } },
                ],
              },
            },
          }
        : {}),
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: input.from } : {}),
              ...(input.to ? { lte: input.to } : {}),
            },
          }
        : {}),
    };

    const [total, reservations] = await this.db.$transaction([
      this.db.reservation.count({ where }),
      this.db.reservation.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        select: reservationSelect,
      }),
    ]);

    return {
      reservations,
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total,
        totalPages: Math.ceil(total / input.pageSize),
      },
    };
  }

  async getReservation(userId: string, organizationId: string, reservationId: string) {
    await this.authorize(userId, organizationId, 'read');
    const reservation = await this.db.reservation.findFirst({
      where: { id: reservationId, organizationId },
      select: reservationSelect,
    });
    if (!reservation) {
      throw new AuthError(404, 'RESERVATION_NOT_FOUND', 'The reservation was not found.');
    }
    return reservation;
  }

  async listParticipants(
    userId: string,
    organizationId: string,
    sessionId: string,
    input: Omit<WorkspaceReservationListInput, 'sessionId'>,
  ) {
    await this.authorize(userId, organizationId, 'read');
    const session = await this.db.session.findFirst({
      where: { id: sessionId, organizationId },
      select: { id: true },
    });
    if (!session) {
      throw new AuthError(404, 'SESSION_NOT_FOUND', 'The session was not found.');
    }
    return this.listReservations(userId, organizationId, { ...input, sessionId });
  }

  async cancelReservation(userId: string, organizationId: string, reservationId: string) {
    await this.authorize(userId, organizationId, 'cancel');

    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT s.id
        FROM sessions AS s
        INNER JOIN reservations AS r
          ON r.session_id = s.id AND r.organization_id = s.organization_id
        WHERE r.id = ${reservationId}::uuid
          AND r.organization_id = ${organizationId}::uuid
        FOR UPDATE OF s
      `;

      const current = await tx.reservation.findFirst({
        where: { id: reservationId, organizationId },
        select: {
          id: true,
          quantity: true,
          sessionId: true,
          status: true,
          reference: true,
          user: { select: { email: true } },
          session: {
            select: {
              startsAt: true,
              status: true,
              workshop: {
                select: {
                  title: true,
                  organization: { select: { name: true } },
                },
              },
            },
          },
        },
      });
      if (!current) {
        throw new AuthError(404, 'RESERVATION_NOT_FOUND', 'The reservation was not found.');
      }
      if (
        current.status !== 'CONFIRMED' ||
        current.session.status !== 'SCHEDULED' ||
        current.session.startsAt <= new Date()
      ) {
        throw new AuthError(
          409,
          'RESERVATION_NOT_CANCELLABLE',
          'Only confirmed reservations for a future scheduled session can be cancelled.',
        );
      }

      const changed = await tx.reservation.updateMany({
        where: { id: reservationId, organizationId, status: 'CONFIRMED' },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      if (changed.count !== 1) {
        throw new AuthError(
          409,
          'RESERVATION_NOT_CANCELLABLE',
          'The reservation can no longer be cancelled.',
        );
      }

      const released = await tx.$executeRaw`
        UPDATE sessions
        SET reserved_count = reserved_count - ${current.quantity},
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ${current.sessionId}::uuid
          AND organization_id = ${organizationId}::uuid
          AND reserved_count >= ${current.quantity}
      `;
      if (released !== 1) {
        throw new Error(
          'Reservation capacity invariant violated during organization cancellation.',
        );
      }

      await tx.outboxEvent.create({
        data: {
          organizationId,
          eventType: 'reservation.cancelled',
          aggregateType: 'RESERVATION',
          aggregateId: reservationId,
          payload: {
            email: current.user.email,
            reference: current.reference,
            workshopTitle: current.session.workshop.title,
            organizationName: current.session.workshop.organization.name,
            startsAt: current.session.startsAt.toISOString(),
          },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'ORGANIZATION_RESERVATION_CANCELLED',
          targetType: 'RESERVATION',
          targetId: reservationId,
          metadata: { quantity: current.quantity, sessionId: current.sessionId },
        },
      });

      return tx.reservation.findFirstOrThrow({
        where: { id: reservationId, organizationId },
        select: reservationSelect,
      });
    });
  }

  async markAttendance(
    userId: string,
    organizationId: string,
    reservationId: string,
    status: AttendanceStatus,
  ) {
    await this.authorize(userId, organizationId, 'attendance');

    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT s.id
        FROM sessions AS s
        INNER JOIN reservations AS r
          ON r.session_id = s.id AND r.organization_id = s.organization_id
        WHERE r.id = ${reservationId}::uuid
          AND r.organization_id = ${organizationId}::uuid
        FOR UPDATE OF s
      `;

      const current = await tx.reservation.findFirst({
        where: { id: reservationId, organizationId },
        select: {
          id: true,
          reference: true,
          status: true,
          user: { select: { email: true } },
          session: {
            select: {
              startsAt: true,
              status: true,
              workshop: {
                select: {
                  title: true,
                  organization: { select: { name: true } },
                },
              },
            },
          },
        },
      });
      if (!current) {
        throw new AuthError(404, 'RESERVATION_NOT_FOUND', 'The reservation was not found.');
      }
      if (
        current.status !== 'CONFIRMED' ||
        current.session.status === 'CANCELLED' ||
        current.session.startsAt > new Date()
      ) {
        throw new AuthError(
          409,
          'RESERVATION_NOT_MARKABLE',
          'Attendance can only be recorded for a confirmed reservation after the session starts.',
        );
      }

      const changed = await tx.reservation.updateMany({
        where: { id: reservationId, organizationId, status: 'CONFIRMED' },
        data: { status },
      });
      if (changed.count !== 1) {
        throw new AuthError(
          409,
          'RESERVATION_NOT_MARKABLE',
          'The reservation attendance has already been recorded.',
        );
      }

      await tx.outboxEvent.create({
        data: {
          organizationId,
          eventType: 'reservation.attendance_recorded',
          aggregateType: 'RESERVATION',
          aggregateId: reservationId,
          payload: {
            email: current.user.email,
            reference: current.reference,
            workshopTitle: current.session.workshop.title,
            organizationName: current.session.workshop.organization.name,
            startsAt: current.session.startsAt.toISOString(),
            status,
          },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'RESERVATION_ATTENDANCE_RECORDED',
          targetType: 'RESERVATION',
          targetId: reservationId,
          metadata: { status },
        },
      });

      return tx.reservation.findFirstOrThrow({
        where: { id: reservationId, organizationId },
        select: reservationSelect,
      });
    });
  }
}
