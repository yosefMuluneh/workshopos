import { createHash, randomBytes } from 'node:crypto';

import { AuthError } from '../auth/errors.js';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaClient } from '../generated/prisma/client.js';

const CREATE_OPERATION = 'CUSTOMER_RESERVATION_CREATE';
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_RESERVATION_QUANTITY = 8;

type CreateReservationInput = {
  sessionId: string;
  quantity: number;
};

type ReservationResponse = {
  reservation: {
    id: string;
    reference: string;
    quantity: number;
    status: 'CONFIRMED';
    createdAt: string;
    session: {
      id: string;
      title: string | null;
      startsAt: string;
      endsAt: string;
      workshop: { id: string; slug: string; title: string };
      organization: { name: string; slug: string };
      venue: { name: string; address: string | null; timezone: string | null } | null;
    };
  };
};

function isUniqueConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

function requestHash(input: CreateReservationInput): string {
  return createHash('sha256')
    .update(JSON.stringify([CREATE_OPERATION, input.sessionId, input.quantity]))
    .digest('hex');
}

function reservationReference(): string {
  return randomBytes(12).toString('hex').toUpperCase();
}

function mapReservation(row: {
  id: string;
  reference: string;
  quantity: number;
  status: string;
  createdAt: Date;
  session: {
    id: string;
    title: string | null;
    startsAt: Date;
    endsAt: Date;
    workshop: {
      id: string;
      slug: string;
      title: string;
      organization: { name: string; slug: string };
    };
    venue: { name: string; address: string | null; timezone: string | null } | null;
  };
}): ReservationResponse {
  return {
    reservation: {
      id: row.id,
      reference: row.reference,
      quantity: row.quantity,
      status: 'CONFIRMED',
      createdAt: row.createdAt.toISOString(),
      session: {
        id: row.session.id,
        title: row.session.title,
        startsAt: row.session.startsAt.toISOString(),
        endsAt: row.session.endsAt.toISOString(),
        workshop: {
          id: row.session.workshop.id,
          slug: row.session.workshop.slug,
          title: row.session.workshop.title,
        },
        organization: row.session.workshop.organization,
        venue: row.session.venue,
      },
    },
  };
}

export class ReservationService {
  constructor(private readonly db: PrismaClient) {}

  private async replayIdempotentRequest(
    userId: string,
    key: string,
    hash: string,
  ): Promise<ReservationResponse | null> {
    const record = await this.db.idempotencyRecord.findUnique({
      where: { userId_operation_key: { userId, operation: CREATE_OPERATION, key } },
    });
    if (!record || record.expiresAt <= new Date()) return null;
    if (record.requestHash !== hash) {
      throw new AuthError(
        409,
        'IDEMPOTENCY_KEY_REUSED',
        'This idempotency key was already used for a different request.',
      );
    }
    if (!record.response) {
      throw new AuthError(
        409,
        'IDEMPOTENCY_REQUEST_IN_PROGRESS',
        'A request with this idempotency key is still being processed.',
      );
    }
    return record.response as unknown as ReservationResponse;
  }

  async createReservation(
    userId: string,
    input: CreateReservationInput,
    idempotencyKey: string,
  ): Promise<ReservationResponse> {
    if (
      !Number.isInteger(input.quantity) ||
      input.quantity < 1 ||
      input.quantity > MAX_RESERVATION_QUANTITY
    ) {
      throw new AuthError(
        400,
        'INVALID_RESERVATION_QUANTITY',
        `Reservation quantity must be between 1 and ${MAX_RESERVATION_QUANTITY}.`,
      );
    }

    const hash = requestHash(input);

    try {
      return await this.db.$transaction(async (tx) => {
        const now = new Date();
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM idempotency_records
          WHERE user_id = ${userId}::uuid
            AND operation = ${CREATE_OPERATION}
            AND key = ${idempotencyKey}
          FOR UPDATE
        `;
        const existing = await tx.idempotencyRecord.findUnique({
          where: {
            userId_operation_key: { userId, operation: CREATE_OPERATION, key: idempotencyKey },
          },
        });

        if (existing && existing.expiresAt > now) {
          if (existing.requestHash !== hash) {
            throw new AuthError(
              409,
              'IDEMPOTENCY_KEY_REUSED',
              'This idempotency key was already used for a different request.',
            );
          }
          if (!existing.response) {
            throw new AuthError(
              409,
              'IDEMPOTENCY_REQUEST_IN_PROGRESS',
              'A request with this idempotency key is still being processed.',
            );
          }
          return existing.response as unknown as ReservationResponse;
        }

        const expiresAt = new Date(now.getTime() + IDEMPOTENCY_TTL_MS);
        if (existing) {
          await tx.idempotencyRecord.update({
            where: { id: existing.id },
            data: { requestHash: hash, response: Prisma.DbNull, expiresAt },
          });
        } else {
          await tx.idempotencyRecord.create({
            data: {
              userId,
              operation: CREATE_OPERATION,
              key: idempotencyKey,
              requestHash: hash,
              expiresAt,
            },
          });
        }

        const existingReservation = await tx.reservation.findFirst({
          where: { userId, sessionId: input.sessionId, status: 'CONFIRMED' },
          select: { id: true },
        });
        if (existingReservation) {
          throw new AuthError(
            409,
            'RESERVATION_ALREADY_EXISTS',
            'You already have a confirmed reservation for this session.',
          );
        }

        const allocated = await tx.$queryRaw<Array<{ id: string; organizationId: string }>>`
          UPDATE "sessions" AS s
          SET "reserved_count" = s."reserved_count" + ${input.quantity},
              "updated_at" = CURRENT_TIMESTAMP
          WHERE s."id" = ${input.sessionId}::uuid
            AND s."status" = 'SCHEDULED'
            AND s."starts_at" > CURRENT_TIMESTAMP
            AND (s."booking_opens_at" IS NULL OR s."booking_opens_at" <= CURRENT_TIMESTAMP)
            AND (s."booking_closes_at" IS NULL OR s."booking_closes_at" > CURRENT_TIMESTAMP)
            AND s."reserved_count" + ${input.quantity} <= s."capacity"
            AND EXISTS (
              SELECT 1
              FROM "workshops" AS w
              INNER JOIN "organizations" AS o ON o."id" = w."organization_id"
              WHERE w."id" = s."workshop_id"
                AND w."organization_id" = s."organization_id"
                AND w."status" = 'PUBLISHED'
                AND w."visibility" = 'PUBLIC'
                AND o."status" = 'ACTIVE'
            )
          RETURNING s."id", s."organization_id" AS "organizationId"
        `;

        if (allocated.length !== 1) {
          const session = await tx.session.findFirst({
            where: {
              id: input.sessionId,
              workshop: {
                is: {
                  status: 'PUBLISHED',
                  visibility: 'PUBLIC',
                  organization: { is: { status: 'ACTIVE' } },
                },
              },
            },
            select: {
              status: true,
              startsAt: true,
              bookingOpensAt: true,
              bookingClosesAt: true,
              capacity: true,
              reservedCount: true,
            },
          });

          if (!session) {
            throw new AuthError(404, 'SESSION_NOT_FOUND', 'The bookable session was not found.');
          }
          const currentTime = new Date();
          if (
            session.status !== 'SCHEDULED' ||
            session.startsAt <= currentTime ||
            (session.bookingOpensAt && session.bookingOpensAt > currentTime) ||
            (session.bookingClosesAt && session.bookingClosesAt <= currentTime)
          ) {
            throw new AuthError(
              409,
              'SESSION_NOT_BOOKABLE',
              'This session is not currently accepting reservations.',
            );
          }
          throw new AuthError(409, 'SESSION_FULL', 'There are not enough seats remaining.');
        }

        const created = await tx.reservation.create({
          data: {
            organizationId: allocated[0]!.organizationId,
            sessionId: input.sessionId,
            userId,
            quantity: input.quantity,
            reference: reservationReference(),
            idempotencyKey,
          },
          select: {
            id: true,
            reference: true,
            quantity: true,
            status: true,
            createdAt: true,
            session: {
              select: {
                id: true,
                title: true,
                startsAt: true,
                endsAt: true,
                workshop: {
                  select: {
                    id: true,
                    slug: true,
                    title: true,
                    organization: { select: { name: true, slug: true } },
                  },
                },
                venue: { select: { name: true, address: true, timezone: true } },
              },
            },
          },
        });

        const response = mapReservation(created as Parameters<typeof mapReservation>[0]);
        const recipient = await tx.user.findUnique({
          where: { id: userId },
          select: { email: true },
        });
        if (!recipient) throw new Error('Reservation customer disappeared during creation.');
        await tx.outboxEvent.create({
          data: {
            organizationId: allocated[0]!.organizationId,
            eventType: 'reservation.created',
            aggregateType: 'RESERVATION',
            aggregateId: created.id,
            payload: {
              email: recipient.email,
              reference: created.reference,
              quantity: created.quantity,
              workshopTitle: created.session.workshop.title,
              organizationName: created.session.workshop.organization.name,
              startsAt: created.session.startsAt.toISOString(),
            },
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId: allocated[0]!.organizationId,
            actorUserId: userId,
            action: 'RESERVATION_CREATED',
            targetType: 'RESERVATION',
            targetId: created.id,
            metadata: { quantity: input.quantity, sessionId: input.sessionId },
          },
        });
        await tx.idempotencyRecord.update({
          where: {
            userId_operation_key: { userId, operation: CREATE_OPERATION, key: idempotencyKey },
          },
          data: { response },
        });
        return response;
      });
    } catch (error) {
      if (error instanceof AuthError) throw error;

      if (isUniqueConflict(error)) {
        const replay = await this.replayIdempotentRequest(userId, idempotencyKey, hash);
        if (replay) return replay;

        const active = await this.db.reservation.findFirst({
          where: { userId, sessionId: input.sessionId, status: 'CONFIRMED' },
          select: { id: true },
        });
        if (active) {
          throw new AuthError(
            409,
            'RESERVATION_ALREADY_EXISTS',
            'You already have a confirmed reservation for this session.',
          );
        }
      }
      throw error;
    }
  }

  async cancelReservation(userId: string, reservationId: string) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT s."id"
        FROM "sessions" AS s
        INNER JOIN "reservations" AS r ON r."session_id" = s."id"
          AND r."organization_id" = s."organization_id"
        WHERE r."id" = ${reservationId}::uuid AND r."user_id" = ${userId}::uuid
        FOR UPDATE OF s
      `;

      const current = await tx.reservation.findFirst({
        where: { id: reservationId, userId },
        select: {
          id: true,
          organizationId: true,
          sessionId: true,
          quantity: true,
          status: true,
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
      if (!current) {
        throw new AuthError(404, 'RESERVATION_NOT_FOUND', 'The reservation was not found.');
      }
      if (current.status !== 'CONFIRMED' || current.session.startsAt <= new Date()) {
        throw new AuthError(
          409,
          'RESERVATION_NOT_CANCELLABLE',
          'This reservation can no longer be cancelled.',
        );
      }

      const changed = await tx.reservation.updateMany({
        where: {
          id: reservationId,
          userId,
          status: 'CONFIRMED',
        },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      if (changed.count !== 1) {
        throw new AuthError(
          409,
          'RESERVATION_NOT_CANCELLABLE',
          'This reservation can no longer be cancelled.',
        );
      }

      const released = await tx.$executeRaw`
        UPDATE "sessions"
        SET "reserved_count" = "reserved_count" - ${current.quantity},
            "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = ${current.sessionId}::uuid
          AND "organization_id" = ${current.organizationId}::uuid
          AND "reserved_count" >= ${current.quantity}
      `;
      if (released !== 1) {
        throw new Error('Reservation capacity invariant violated during cancellation.');
      }

      await tx.outboxEvent.create({
        data: {
          organizationId: current.organizationId,
          eventType: 'reservation.cancelled',
          aggregateType: 'RESERVATION',
          aggregateId: current.id,
          payload: {
            email: current.user.email,
            reference: (await tx.reservation.findUniqueOrThrow({
              where: { id: current.id },
              select: { reference: true },
            })).reference,
            workshopTitle: current.session.workshop.title,
            organizationName: current.session.workshop.organization.name,
            startsAt: current.session.startsAt.toISOString(),
          },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: current.organizationId,
          actorUserId: userId,
          action: 'RESERVATION_CANCELLED',
          targetType: 'RESERVATION',
          targetId: current.id,
          metadata: { quantity: current.quantity, sessionId: current.sessionId },
        },
      });

      return tx.reservation.findFirstOrThrow({
        where: { id: reservationId, userId },
        select: {
          id: true,
          reference: true,
          quantity: true,
          status: true,
          cancelledAt: true,
          updatedAt: true,
        },
      });
    });
  }
}
