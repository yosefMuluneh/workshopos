import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { prisma } from '../db/client.js';
import { createApp } from '../app.js';
import { PublicExperienceService } from './service.js';
import { publicWorkshopDetailResponseSchema } from '@workshopos/contracts';

const suffix = randomUUID().slice(0, 8);
const organizationSlug = 'public-test-' + suffix;
const organizationIds: string[] = [];
const venueIds: string[] = [];
const categorySlug = 'public-category-' + suffix;
const app = createApp({
  checkDatabase: async () => undefined,
  publicExperienceService: new PublicExperienceService(prisma),
});

describe.sequential('public workshop discovery API integration', () => {
  beforeAll(async () => {
    await prisma.$connect();
    const organization = await prisma.organization.create({
      data: { name: 'Public Test Organization ' + suffix, slug: organizationSlug },
    });
    organizationIds.push(organization.id);
    const category = await prisma.category.create({
      data: { name: 'Public Category ' + suffix, slug: categorySlug, isActive: true },
    });

    const venue = await prisma.venue.create({
      data: {
        organizationId: organization.id,
        name: 'Public Test Studio',
        address: '1 Workshop Lane',
        timezone: 'Africa/Addis_Ababa',
      },
    });
    venueIds.push(venue.id);

    const publicWorkshop = await prisma.workshop.create({
      data: {
        organizationId: organization.id,
        categoryId: category.id,
        slug: 'public-workshop',
        title: 'Public Woodworking Workshop',
        summary: 'Learn practical woodworking skills.',
        description: 'A detailed public workshop description.',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        publishedAt: new Date(),
      },
    });
    await prisma.session.create({
      data: {
        organizationId: organization.id,
        workshopId: publicWorkshop.id,
        title: 'Saturday Session',
        venueId: venue.id,
        startsAt: new Date(Date.now() + 7 * 86_400_000),
        endsAt: new Date(Date.now() + 7 * 86_400_000 + 3_600_000),
        bookingOpensAt: new Date(Date.now() - 86_400_000),
        bookingClosesAt: new Date(Date.now() + 6 * 86_400_000),
        capacity: 20,
        reservedCount: 4,
      },
    });

    await prisma.workshop.create({
      data: {
        organizationId: organization.id,
        slug: 'unlisted-workshop',
        title: 'Secret Unlisted Workshop',
        status: 'PUBLISHED',
        visibility: 'UNLISTED',
        publishedAt: new Date(),
      },
    });

    await prisma.workshop.create({
      data: {
        organizationId: organization.id,
        slug: 'draft-workshop',
        title: 'Draft Workshop',
        status: 'DRAFT',
        visibility: 'PUBLIC',
      },
    });
  });

  afterAll(async () => {
    if (organizationIds.length) {
      await prisma.session.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await prisma.workshop.deleteMany({ where: { organizationId: { in: organizationIds } } });
      if (venueIds.length) await prisma.venue.deleteMany({ where: { id: { in: venueIds } } });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    }
    await prisma.category.deleteMany({ where: { slug: categorySlug } });
    await prisma.$disconnect();
  });

  it('lists only active categories used by public published workshops', async () => {
    const response = await request(app).get('/api/v1/workshop-categories');
    expect(response.status).toBe(200);
    expect(response.body.categories).toContainEqual({
      name: 'Public Category ' + suffix,
      slug: categorySlug,
    });
  });

  it('lists only public published workshops from active organizations', async () => {
    const response = await request(app).get('/api/v1/workshops');
    expect(response.status).toBe(200);
    expect(response.body.workshops.map((item: { slug: string }) => item.slug)).toContain(
      'public-workshop',
    );
    expect(response.body.workshops.map((item: { slug: string }) => item.slug)).not.toContain(
      'unlisted-workshop',
    );
    expect(response.body.workshops.map((item: { slug: string }) => item.slug)).not.toContain(
      'draft-workshop',
    );
  });

  it('filters by text and category and returns stable pagination metadata', async () => {
    const response = await request(app).get(
      '/api/v1/workshops?q=WOODWORKING&category=' + categorySlug + '&page=1&pageSize=1',
    );
    expect(response.status).toBe(200);
    expect(response.body.workshops).toHaveLength(1);
    expect(response.body.workshops[0].slug).toBe('public-workshop');
    expect(response.body.pagination).toMatchObject({
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
  });

  it('returns public workshop detail and upcoming session summaries', async () => {
    const response = await request(app).get(
      '/api/v1/workshops/' + organizationSlug + '/public-workshop',
    );
    expect(response.status).toBe(200);
    const contractResult = publicWorkshopDetailResponseSchema.safeParse(response.body);
    expect(
      contractResult.success,
      contractResult.success ? undefined : JSON.stringify(contractResult.error.issues),
    ).toBe(true);
    expect(response.body.workshop).toMatchObject({
      slug: 'public-workshop',
      description: 'A detailed public workshop description.',
    });
    expect(response.body.workshop.upcomingSessions).toHaveLength(1);
    expect(response.body.workshop.upcomingSessions[0]).toMatchObject({
      title: 'Saturday Session',
      capacity: 20,
      reservedCount: 4,
      venue: {
        name: 'Public Test Studio',
        address: '1 Workshop Lane',
        timezone: 'Africa/Addis_Ababa',
      },
    });
    expect(response.body.workshop.upcomingSessions[0].bookingOpensAt).toBeTruthy();
    expect(response.body.workshop.upcomingSessions[0].bookingClosesAt).toBeTruthy();
    expect(response.body.workshop).not.toHaveProperty('organizationId');
  });

  it('does not reveal unlisted workshops through the detail endpoint', async () => {
    const response = await request(app).get(
      '/api/v1/workshops/' + organizationSlug + '/unlisted-workshop',
    );
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('WORKSHOP_NOT_FOUND');
  });

  it('rejects invalid pagination parameters', async () => {
    const response = await request(app).get('/api/v1/workshops?page=0&pageSize=1000');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
