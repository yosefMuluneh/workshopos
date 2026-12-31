import { randomUUID } from 'node:crypto';

import { AuthError } from '../auth/errors.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

export type OperationsRole = 'OWNER' | 'ADMIN' | 'WORKSHOP_MANAGER' | 'STAFF';

type WorkshopInput = {
  title: string;
  slug?: string | undefined;
  summary?: string | null | undefined;
  description?: string | null | undefined;
  categoryId?: string | null | undefined;
  categoryName?: string | undefined;
  visibility?: 'PUBLIC' | 'UNLISTED' | undefined;
};
type UpdateInput<T> = { [K in keyof T]?: T[K] | undefined };
type WorkshopUpdate = UpdateInput<WorkshopInput>;
type VenueInput = {
  name: string;
  address?: string | null | undefined;
  timezone?: string | null | undefined;
};
type VenueUpdate = UpdateInput<VenueInput>;
type SessionInput = {
  workshopId: string;
  venueId?: string | null | undefined;
  title?: string | null | undefined;
  startsAt: Date;
  endsAt: Date;
  bookingOpensAt?: Date | null | undefined;
  bookingClosesAt?: Date | null | undefined;
  capacity: number;
};
type SessionUpdate = UpdateInput<Omit<SessionInput, 'workshopId'>>;

const canManage = new Set<OperationsRole>(['OWNER', 'ADMIN', 'WORKSHOP_MANAGER']);

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .trim()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}
function uniqueConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
function assertTimezone(value: string | null | undefined): void {
  if (!value) return;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
  } catch {
    throw new AuthError(400, 'INVALID_TIMEZONE', 'The timezone must be a valid IANA timezone.');
  }
}
function assertSessionWindow(
  input: Pick<
    SessionInput,
    'startsAt' | 'endsAt' | 'bookingOpensAt' | 'bookingClosesAt' | 'capacity'
  >,
): void {
  const now = new Date();
  if (input.startsAt <= now)
    throw new AuthError(400, 'SESSION_MUST_BE_FUTURE', 'A session must start in the future.');
  if (input.endsAt <= input.startsAt)
    throw new AuthError(400, 'INVALID_SESSION_TIME', 'The session end must be after its start.');
  if (!Number.isInteger(input.capacity) || input.capacity < 1)
    throw new AuthError(400, 'INVALID_CAPACITY', 'Capacity must be a positive whole number.');
  if (input.bookingOpensAt && input.bookingOpensAt >= input.startsAt) {
    throw new AuthError(
      400,
      'INVALID_BOOKING_WINDOW',
      'Booking must open before the session starts.',
    );
  }
  if (input.bookingClosesAt && input.bookingClosesAt > input.startsAt) {
    throw new AuthError(
      400,
      'INVALID_BOOKING_WINDOW',
      'Booking must close no later than the session start.',
    );
  }
  if (
    input.bookingOpensAt &&
    input.bookingClosesAt &&
    input.bookingClosesAt <= input.bookingOpensAt
  ) {
    throw new AuthError(400, 'INVALID_BOOKING_WINDOW', 'Booking must close after it opens.');
  }
}

export class WorkshopOperationsService {
  constructor(private readonly db: PrismaClient) {}

  private async membership(userId: string, organizationId: string) {
    const membership = await this.db.organizationMembership.findFirst({
      where: {
        userId,
        organizationId,
        status: 'ACTIVE',
        organization: { is: { status: 'ACTIVE' } },
      },
    });
    if (!membership)
      throw new AuthError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
    return membership;
  }
  private async authorize(userId: string, organizationId: string, manage = false) {
    const membership = await this.membership(userId, organizationId);
    if (manage && !canManage.has(membership.role as OperationsRole)) {
      throw new AuthError(
        403,
        'FORBIDDEN',
        'You do not have permission to manage workshop operations.',
      );
    }
    return membership;
  }
  private async resolveCategory(
    tx: Prisma.TransactionClient,
    categoryId?: string | null,
    categoryName?: string,
  ) {
    if (categoryName) {
      const name = categoryName
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
      return tx.category.upsert({
        where: { name },
        update: { isActive: true },
        create: {
          name,
          slug: (slugify(name).slice(0, 80) || 'category') + '-' + randomUUID().slice(0, 8),
          description: null,
        },
      });
    }
    if (categoryId) {
      const category = await tx.category.findFirst({
        where: { id: categoryId, isActive: true },
      });
      if (!category)
        throw new AuthError(400, 'CATEGORY_NOT_FOUND', 'The active category was not found.');
      return category;
    }
    return null;
  }
  async listCategories() {
    return this.db.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, slug: true, description: true },
    });
  }
  async listWorkshops(userId: string, organizationId: string) {
    await this.authorize(userId, organizationId);
    return this.db.workshop.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        _count: { select: { sessions: true } },
      },
    });
  }
  async getWorkshop(userId: string, organizationId: string, workshopId: string) {
    await this.authorize(userId, organizationId);
    const workshop = await this.db.workshop.findFirst({
      where: { id: workshopId, organizationId },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        sessions: { orderBy: { startsAt: 'asc' }, include: { venue: true } },
      },
    });
    if (!workshop) throw new AuthError(404, 'WORKSHOP_NOT_FOUND', 'The workshop was not found.');
    return workshop;
  }
  async createWorkshop(userId: string, organizationId: string, input: WorkshopInput) {
    await this.authorize(userId, organizationId, true);
    const slug = slugify(input.slug || input.title);
    if (!slug)
      throw new AuthError(
        400,
        'INVALID_WORKSHOP_SLUG',
        'The workshop title must produce a valid slug.',
      );
    try {
      return await this.db.$transaction(async (tx) => {
        const category = await this.resolveCategory(tx, input.categoryId, input.categoryName);
        const workshop = await tx.workshop.create({
          data: {
            organizationId,
            slug,
            title: input.title.trim(),
            summary: input.summary?.trim() || null,
            description: input.description?.trim() || null,
            categoryId: category?.id ?? null,
            visibility: input.visibility ?? 'PUBLIC',
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: userId,
            action: 'WORKSHOP_CREATED',
            targetType: 'WORKSHOP',
            targetId: workshop.id,
            metadata: { slug },
          },
        });
        return workshop;
      });
    } catch (error) {
      if (uniqueConflict(error))
        throw new AuthError(
          409,
          'WORKSHOP_SLUG_TAKEN',
          'A workshop with that slug already exists in this organization.',
        );
      throw error;
    }
  }
  async updateWorkshop(
    userId: string,
    organizationId: string,
    workshopId: string,
    input: WorkshopUpdate,
  ) {
    await this.authorize(userId, organizationId, true);
    const current = await this.db.workshop.findFirst({ where: { id: workshopId, organizationId } });
    if (!current) throw new AuthError(404, 'WORKSHOP_NOT_FOUND', 'The workshop was not found.');
    if (current.status === 'ARCHIVED')
      throw new AuthError(409, 'WORKSHOP_ARCHIVED', 'Archived workshops cannot be edited.');
    const slug = input.slug !== undefined ? slugify(input.slug) : undefined;
    if (slug !== undefined && !slug)
      throw new AuthError(400, 'INVALID_WORKSHOP_SLUG', 'The workshop slug is invalid.');
    try {
      return await this.db.$transaction(async (tx) => {
        const category =
          input.categoryName !== undefined || input.categoryId !== undefined
            ? await this.resolveCategory(tx, input.categoryId, input.categoryName)
            : undefined;
        const changed = await tx.workshop.updateMany({
          where: { id: workshopId, organizationId, status: { not: 'ARCHIVED' } },
          data: {
            ...(input.title !== undefined ? { title: input.title.trim() } : {}),
            ...(slug !== undefined ? { slug } : {}),
            ...(input.summary !== undefined ? { summary: input.summary?.trim() || null } : {}),
            ...(input.description !== undefined
              ? { description: input.description?.trim() || null }
              : {}),
            ...(category !== undefined ? { categoryId: category?.id ?? null } : {}),
            ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
          },
        });
        if (changed.count !== 1)
          throw new AuthError(409, 'WORKSHOP_ARCHIVED', 'Archived workshops cannot be edited.');
        const workshop = await tx.workshop.findFirstOrThrow({
          where: { id: workshopId, organizationId },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: userId,
            action: 'WORKSHOP_UPDATED',
            targetType: 'WORKSHOP',
            targetId: workshopId,
            metadata: { fields: Object.keys(input) },
          },
        });
        return workshop;
      });
    } catch (error) {
      if (uniqueConflict(error))
        throw new AuthError(
          409,
          'WORKSHOP_SLUG_TAKEN',
          'A workshop with that slug already exists in this organization.',
        );
      throw error;
    }
  }
  async publishWorkshop(userId: string, organizationId: string, workshopId: string) {
    await this.authorize(userId, organizationId, true);
    return this.db.$transaction(async (tx) => {
      const workshop = await tx.workshop.findFirst({
        where: { id: workshopId, organizationId },
        include: { category: true },
      });
      if (!workshop) throw new AuthError(404, 'WORKSHOP_NOT_FOUND', 'The workshop was not found.');
      if (workshop.status !== 'DRAFT')
        throw new AuthError(
          409,
          'INVALID_WORKSHOP_TRANSITION',
          'Only draft workshops can be published.',
        );
      if (workshop.categoryId && !workshop.category?.isActive)
        throw new AuthError(
          409,
          'CATEGORY_INACTIVE',
          'Choose an active category before publishing.',
        );
      const upcoming = await tx.session.count({
        where: { organizationId, workshopId, status: 'SCHEDULED', startsAt: { gt: new Date() } },
      });
      if (upcoming === 0)
        throw new AuthError(
          409,
          'WORKSHOP_REQUIRES_SESSION',
          'Add at least one future scheduled session before publishing.',
        );
      const changed = await tx.workshop.updateMany({
        where: { id: workshopId, organizationId, status: 'DRAFT' },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });
      if (changed.count !== 1)
        throw new AuthError(
          409,
          'INVALID_WORKSHOP_TRANSITION',
          'The workshop status changed; refresh and try again.',
        );
      const updated = await tx.workshop.findFirstOrThrow({
        where: { id: workshopId, organizationId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'WORKSHOP_PUBLISHED',
          targetType: 'WORKSHOP',
          targetId: workshopId,
        },
      });
      return updated;
    });
  }
  async archiveWorkshop(userId: string, organizationId: string, workshopId: string) {
    await this.authorize(userId, organizationId, true);
    return this.db.$transaction(async (tx) => {
      const current = await tx.workshop.findFirst({ where: { id: workshopId, organizationId } });
      if (!current) throw new AuthError(404, 'WORKSHOP_NOT_FOUND', 'The workshop was not found.');
      if (current.status === 'ARCHIVED')
        throw new AuthError(409, 'WORKSHOP_ALREADY_ARCHIVED', 'The workshop is already archived.');
      const changed = await tx.workshop.updateMany({
        where: { id: workshopId, organizationId, status: { not: 'ARCHIVED' } },
        data: { status: 'ARCHIVED' },
      });
      if (changed.count !== 1)
        throw new AuthError(409, 'WORKSHOP_ALREADY_ARCHIVED', 'The workshop is already archived.');
      const updated = await tx.workshop.findFirstOrThrow({
        where: { id: workshopId, organizationId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'WORKSHOP_ARCHIVED',
          targetType: 'WORKSHOP',
          targetId: workshopId,
        },
      });
      return updated;
    });
  }
  async listVenues(userId: string, organizationId: string) {
    await this.authorize(userId, organizationId);
    return this.db.venue.findMany({ where: { organizationId }, orderBy: { name: 'asc' } });
  }
  async createVenue(userId: string, organizationId: string, input: VenueInput) {
    await this.authorize(userId, organizationId, true);
    assertTimezone(input.timezone);
    return this.db.$transaction(async (tx) => {
      const venue = await tx.venue.create({
        data: {
          organizationId,
          name: input.name.trim(),
          address: input.address?.trim() || null,
          timezone: input.timezone || null,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'VENUE_CREATED',
          targetType: 'VENUE',
          targetId: venue.id,
        },
      });
      return venue;
    });
  }
  async updateVenue(userId: string, organizationId: string, venueId: string, input: VenueUpdate) {
    await this.authorize(userId, organizationId, true);
    assertTimezone(input.timezone);
    const current = await this.db.venue.findFirst({ where: { id: venueId, organizationId } });
    if (!current) throw new AuthError(404, 'VENUE_NOT_FOUND', 'The venue was not found.');
    return this.db.$transaction(async (tx) => {
      const venue = await tx.venue.update({
        where: { id: venueId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'VENUE_UPDATED',
          targetType: 'VENUE',
          targetId: venueId,
          metadata: { fields: Object.keys(input) },
        },
      });
      return venue;
    });
  }
  async deactivateVenue(userId: string, organizationId: string, venueId: string) {
    await this.authorize(userId, organizationId, true);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM venues WHERE id = ${venueId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
      const venue = await tx.venue.findFirst({ where: { id: venueId, organizationId } });
      if (!venue) throw new AuthError(404, 'VENUE_NOT_FOUND', 'The venue was not found.');
      if (!venue.isActive)
        throw new AuthError(409, 'VENUE_INACTIVE', 'The venue is already inactive.');
      const upcomingSessions = await tx.session.count({
        where: { organizationId, venueId, status: 'SCHEDULED', endsAt: { gt: new Date() } },
      });
      if (upcomingSessions > 0)
        throw new AuthError(
          409,
          'VENUE_HAS_UPCOMING_SESSIONS',
          'Move or cancel upcoming sessions before deactivating this venue.',
        );
      await tx.venue.update({ where: { id: venueId }, data: { isActive: false } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'VENUE_DEACTIVATED',
          targetType: 'VENUE',
          targetId: venueId,
        },
      });
      return { id: venueId, isActive: false };
    });
  }
  async listSessions(userId: string, organizationId: string, workshopId?: string) {
    await this.authorize(userId, organizationId);
    return this.db.session.findMany({
      where: { organizationId, ...(workshopId ? { workshopId } : {}) },
      orderBy: { startsAt: 'asc' },
      include: {
        workshop: { select: { id: true, title: true, slug: true, status: true } },
        venue: { select: { id: true, name: true, timezone: true } },
      },
    });
  }
  async createSession(userId: string, organizationId: string, input: SessionInput) {
    await this.authorize(userId, organizationId, true);
    assertSessionWindow(input);
    return this.db.$transaction(async (tx) => {
      const workshop = await tx.workshop.findFirst({
        where: { id: input.workshopId, organizationId, status: { not: 'ARCHIVED' } },
      });
      if (!workshop)
        throw new AuthError(
          404,
          'WORKSHOP_NOT_FOUND',
          'An active workshop in this organization is required.',
        );
      if (input.venueId) {
        await tx.$queryRaw`SELECT id FROM venues WHERE id = ${input.venueId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
        const venue = await tx.venue.findFirst({
          where: { id: input.venueId, organizationId, isActive: true },
        });
        if (!venue)
          throw new AuthError(
            400,
            'VENUE_NOT_FOUND',
            'An active venue in this organization is required.',
          );
        const overlap = await tx.session.findFirst({
          where: {
            organizationId,
            venueId: input.venueId,
            status: 'SCHEDULED',
            startsAt: { lt: input.endsAt },
            endsAt: { gt: input.startsAt },
          },
        });
        if (overlap)
          throw new AuthError(
            409,
            'VENUE_TIME_CONFLICT',
            'The venue already has a scheduled session during this time.',
          );
      }
      const session = await tx.session.create({
        data: {
          organizationId,
          workshopId: input.workshopId,
          venueId: input.venueId || null,
          title: input.title?.trim() || null,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          bookingOpensAt: input.bookingOpensAt || null,
          bookingClosesAt: input.bookingClosesAt || null,
          capacity: input.capacity,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'SESSION_CREATED',
          targetType: 'SESSION',
          targetId: session.id,
        },
      });
      return session;
    });
  }
  async updateSession(
    userId: string,
    organizationId: string,
    sessionId: string,
    input: SessionUpdate,
  ) {
    await this.authorize(userId, organizationId, true);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${sessionId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
      const current = await tx.session.findFirst({ where: { id: sessionId, organizationId } });
      if (!current) throw new AuthError(404, 'SESSION_NOT_FOUND', 'The session was not found.');
      if (current.status !== 'SCHEDULED')
        throw new AuthError(409, 'SESSION_NOT_SCHEDULED', 'Only scheduled sessions can be edited.');
      if (input.capacity !== undefined && input.capacity < current.reservedCount)
        throw new AuthError(
          409,
          'CAPACITY_BELOW_RESERVED',
          'Capacity cannot be lower than the current reserved count.',
        );
      const next = {
        startsAt: input.startsAt ?? current.startsAt,
        endsAt: input.endsAt ?? current.endsAt,
        bookingOpensAt:
          input.bookingOpensAt === undefined ? current.bookingOpensAt : input.bookingOpensAt,
        bookingClosesAt:
          input.bookingClosesAt === undefined ? current.bookingClosesAt : input.bookingClosesAt,
        capacity: input.capacity ?? current.capacity,
      };
      assertSessionWindow(next);
      const venueId = input.venueId === undefined ? current.venueId : input.venueId;
      if (venueId) {
        await tx.$queryRaw`SELECT id FROM venues WHERE id = ${venueId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
        const venue = await tx.venue.findFirst({
          where: { id: venueId, organizationId, isActive: true },
        });
        if (!venue)
          throw new AuthError(
            400,
            'VENUE_NOT_FOUND',
            'An active venue in this organization is required.',
          );
        const overlap = await tx.session.findFirst({
          where: {
            organizationId,
            venueId,
            status: 'SCHEDULED',
            id: { not: sessionId },
            startsAt: { lt: next.endsAt },
            endsAt: { gt: next.startsAt },
          },
        });
        if (overlap)
          throw new AuthError(
            409,
            'VENUE_TIME_CONFLICT',
            'The venue already has a scheduled session during this time.',
          );
      }
      const changed = await tx.session.updateMany({
        where: { id: sessionId, organizationId, status: 'SCHEDULED' },
        data: {
          ...(input.venueId !== undefined ? { venueId: input.venueId } : {}),
          ...(input.title !== undefined ? { title: input.title?.trim() || null } : {}),
          startsAt: next.startsAt,
          endsAt: next.endsAt,
          bookingOpensAt: next.bookingOpensAt,
          bookingClosesAt: next.bookingClosesAt,
          capacity: next.capacity,
        },
      });
      if (changed.count !== 1)
        throw new AuthError(409, 'SESSION_NOT_SCHEDULED', 'Only scheduled sessions can be edited.');
      const updated = await tx.session.findFirstOrThrow({
        where: { id: sessionId, organizationId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'SESSION_UPDATED',
          targetType: 'SESSION',
          targetId: sessionId,
          metadata: { fields: Object.keys(input) },
        },
      });
      return updated;
    });
  }
  async cancelSession(userId: string, organizationId: string, sessionId: string) {
    await this.authorize(userId, organizationId, true);
    return this.db.$transaction(async (tx) => {
      // Session-first locking is shared with customer reservation cancellation.
      // It serializes all capacity and reservation lifecycle changes for this session.
      await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${sessionId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
      const session = await tx.session.findFirst({ where: { id: sessionId, organizationId } });
      if (!session) throw new AuthError(404, 'SESSION_NOT_FOUND', 'The session was not found.');
      if (session.status !== 'SCHEDULED')
        throw new AuthError(
          409,
          'SESSION_NOT_SCHEDULED',
          'Only scheduled sessions can be cancelled.',
        );

      const reservationsToCancel = await tx.reservation.findMany({
        where: { sessionId, organizationId, status: 'CONFIRMED' },
        select: {
          id: true,
          reference: true,
          user: { select: { email: true } },
          session: {
            select: {
              startsAt: true,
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
      const cancelledAt = new Date();
      const cancelledReservations = await tx.reservation.updateMany({
        where: { sessionId, organizationId, status: 'CONFIRMED' },
        data: { status: 'CANCELLED', cancelledAt },
      });
      if (cancelledReservations.count !== reservationsToCancel.length) {
        throw new Error(
          'Session reservation cancellation count changed while holding the session lock.',
        );
      }
      if (reservationsToCancel.length > 0) {
        await tx.outboxEvent.createMany({
          data: reservationsToCancel.map((reservation) => ({
            organizationId,
            eventType: 'reservation.cancelled',
            aggregateType: 'RESERVATION',
            aggregateId: reservation.id,
            payload: {
              email: reservation.user.email,
              reference: reservation.reference,
              workshopTitle: reservation.session.workshop.title,
              organizationName: reservation.session.workshop.organization.name,
              startsAt: reservation.session.startsAt.toISOString(),
            },
          })),
        });
      }

      const changed = await tx.session.updateMany({
        where: {
          id: sessionId,
          organizationId,
          status: 'SCHEDULED',
        },
        data: { status: 'CANCELLED', reservedCount: 0 },
      });
      if (changed.count !== 1)
        throw new AuthError(
          409,
          'SESSION_NOT_SCHEDULED',
          'Only scheduled sessions can be cancelled.',
        );

      const updated = await tx.session.findFirstOrThrow({
        where: { id: sessionId, organizationId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'SESSION_CANCELLED',
          targetType: 'SESSION',
          targetId: sessionId,
          metadata: { reservationsCancelled: cancelledReservations.count },
        },
      });
      return updated;
    });
  }
  async completeSession(userId: string, organizationId: string, sessionId: string) {
    await this.authorize(userId, organizationId, true);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${sessionId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
      const session = await tx.session.findFirst({ where: { id: sessionId, organizationId } });
      if (!session) throw new AuthError(404, 'SESSION_NOT_FOUND', 'The session was not found.');
      if (session.status !== 'SCHEDULED' || session.endsAt > new Date()) {
        throw new AuthError(
          409,
          'SESSION_NOT_COMPLETE',
          'Only scheduled sessions whose end time has passed can be completed.',
        );
      }
      const changed = await tx.session.updateMany({
        where: {
          id: sessionId,
          organizationId,
          status: 'SCHEDULED',
          endsAt: { lte: new Date() },
        },
        data: { status: 'COMPLETED' },
      });
      if (changed.count !== 1)
        throw new AuthError(
          409,
          'SESSION_NOT_COMPLETE',
          'Only scheduled sessions whose end time has passed can be completed.',
        );
      const updated = await tx.session.findFirstOrThrow({
        where: { id: sessionId, organizationId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'SESSION_COMPLETED',
          targetType: 'SESSION',
          targetId: sessionId,
        },
      });
      return updated;
    });
  }
}
