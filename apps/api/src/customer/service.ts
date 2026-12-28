import type { PrismaClient } from '../generated/prisma/client.js';

export type CustomerReservationQuery = {
  page: number;
  pageSize: number;
  status?: 'CONFIRMED' | 'CANCELLED' | 'ATTENDED' | 'NO_SHOW' | 'EXPIRED';
};

export class CustomerExperienceService {
  constructor(private readonly db: PrismaClient) {}

  async listReservations(userId: string, input: CustomerReservationQuery) {
    const where = {
      userId,
      ...(input.status ? { status: input.status } : {}),
    };
    const skip = (input.page - 1) * input.pageSize;

    const [rows, total] = await this.db.$transaction([
      this.db.reservation.findMany({
        where,
        select: {
          id: true,
          reference: true,
          quantity: true,
          status: true,
          cancelledAt: true,
          createdAt: true,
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
                  slug: true,
                  title: true,
                  organization: { select: { name: true, slug: true } },
                },
              },
              venue: {
                select: {
                  name: true,
                  address: true,
                  timezone: true,
                },
              },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: input.pageSize,
      }),
      this.db.reservation.count({ where }),
    ]);

    return {
      reservations: rows.map((reservation) => ({
        id: reservation.id,
        reference: reservation.reference,
        quantity: reservation.quantity,
        status: reservation.status,
        cancelledAt: reservation.cancelledAt?.toISOString() ?? null,
        createdAt: reservation.createdAt.toISOString(),
        session: {
          id: reservation.session.id,
          title: reservation.session.title,
          startsAt: reservation.session.startsAt.toISOString(),
          endsAt: reservation.session.endsAt.toISOString(),
          status: reservation.session.status,
        },
        workshop: {
          id: reservation.session.workshop.id,
          slug: reservation.session.workshop.slug,
          title: reservation.session.workshop.title,
        },
        organization: reservation.session.workshop.organization,
        venue: reservation.session.venue,
      })),
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total,
        totalPages: Math.ceil(total / input.pageSize),
      },
    };
  }
}
