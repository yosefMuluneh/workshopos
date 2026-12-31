import type { PrismaClient } from '../generated/prisma/client.js';
import { AuthError } from '../auth/errors.js';

export type PublicWorkshopQuery = {
  q?: string;
  category?: string;
  page: number;
  pageSize: number;
};

const publicWorkshopWhere = {
  status: 'PUBLISHED' as const,
  visibility: 'PUBLIC' as const,
  publishedAt: { not: null },
  organization: { is: { status: 'ACTIVE' as const } },
};

function publicWorkshopSelect(now: Date) {
  return {
    id: true,
    slug: true,
    title: true,
    summary: true,
    publishedAt: true,
    organization: { select: { name: true, slug: true } },
    category: { select: { name: true, slug: true, isActive: true } },
    sessions: {
      where: { status: 'SCHEDULED' as const, startsAt: { gt: now } },
      orderBy: { startsAt: 'asc' as const },
      take: 3,
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        capacity: true,
        reservedCount: true,
        bookingOpensAt: true,
        bookingClosesAt: true,
        venue: { select: { name: true, address: true, timezone: true } },
      },
    },
  };
}

function toPublicWorkshop<
  T extends {
    category: { name: string; slug: string; isActive: boolean } | null;
    sessions: {
      id: string;
      title: string | null;
      startsAt: Date;
      endsAt: Date;
      capacity: number;
      reservedCount: number;
      bookingOpensAt: Date | null;
      bookingClosesAt: Date | null;
      venue: { name: string; address: string | null; timezone: string | null } | null;
    }[];
  },
>(workshop: T) {
  return {
    ...workshop,
    category: workshop.category?.isActive
      ? { name: workshop.category.name, slug: workshop.category.slug }
      : null,
    upcomingSessions: workshop.sessions.map((session) => ({
      id: session.id,
      title: session.title,
      startsAt: session.startsAt.toISOString(),
      endsAt: session.endsAt.toISOString(),
      capacity: session.capacity,
      reservedCount: session.reservedCount,
      bookingOpensAt: session.bookingOpensAt?.toISOString() ?? null,
      bookingClosesAt: session.bookingClosesAt?.toISOString() ?? null,
      venue: session.venue,
    })),
    sessions: undefined,
  };
}

export class PublicExperienceService {
  constructor(private readonly db: PrismaClient) {}

  async listWorkshops(input: PublicWorkshopQuery) {
    const q = input.q?.trim();
    const now = new Date();
    const where = {
      ...publicWorkshopWhere,
      ...(input.category ? { category: { is: { slug: input.category, isActive: true } } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' as const } },
              { summary: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
              {
                organization: {
                  is: {
                    status: 'ACTIVE' as const,
                    name: { contains: q, mode: 'insensitive' as const },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const skip = (input.page - 1) * input.pageSize;
    const [rows, total] = await this.db.$transaction([
      this.db.workshop.findMany({
        where,
        select: publicWorkshopSelect(now),
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        skip,
        take: input.pageSize,
      }),
      this.db.workshop.count({ where }),
    ]);
    return {
      workshops: rows.map(toPublicWorkshop),
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total,
        totalPages: Math.ceil(total / input.pageSize),
      },
    };
  }

  async listCategories() {
    const categories = await this.db.category.findMany({
      where: {
        isActive: true,
        workshops: { some: publicWorkshopWhere },
      },
      select: { name: true, slug: true },
      orderBy: { name: 'asc' },
    });
    return { categories };
  }

  async getWorkshop(organizationSlug: string, workshopSlug: string) {
    const now = new Date();
    const workshop = await this.db.workshop.findFirst({
      where: {
        ...publicWorkshopWhere,
        slug: workshopSlug,
        organization: { is: { slug: organizationSlug, status: 'ACTIVE' } },
      },
      select: { ...publicWorkshopSelect(now), description: true },
    });
    if (!workshop) {
      throw new AuthError(404, 'WORKSHOP_NOT_FOUND', 'The workshop was not found.');
    }
    return toPublicWorkshop(workshop);
  }
}
