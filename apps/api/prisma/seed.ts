import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const category = await prisma.category.upsert({
    where: { slug: 'creative-arts' },
    update: { name: 'Creative Arts', isActive: true },
    create: {
      name: 'Creative Arts',
      slug: 'creative-arts',
      description: 'Hands-on creative workshops.',
    },
  });

  const organization = await prisma.organization.upsert({
    where: { slug: 'sample-studio' },
    update: { name: 'Sample Studio', status: 'ACTIVE' },
    create: {
      name: 'Sample Studio',
      slug: 'sample-studio',
      description: 'A sample organization for local development.',
      timezone: 'Africa/Addis_Ababa',
    },
  });

  const workshop = await prisma.workshop.upsert({
    where: {
      organizationId_slug: {
        organizationId: organization.id,
        slug: 'intro-to-pottery',
      },
    },
    update: { title: 'Introduction to Pottery', status: 'PUBLISHED' },
    create: {
      organizationId: organization.id,
      categoryId: category.id,
      slug: 'intro-to-pottery',
      title: 'Introduction to Pottery',
      summary: 'Learn the foundations of working with clay.',
      status: 'PUBLISHED',
      publishedAt: new Date(),
    },
  });

  const venue = await prisma.venue.upsert({
    where: {
      id_organizationId: {
        id: '00000000-0000-4000-8000-000000000001',
        organizationId: organization.id,
      },
    },
    update: { name: 'Main Studio', isActive: true },
    create: {
      id: '00000000-0000-4000-8000-000000000001',
      organizationId: organization.id,
      name: 'Main Studio',
      address: 'Sample address — replace for local testing',
      timezone: 'Africa/Addis_Ababa',
    },
  });

  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  startsAt.setUTCHours(8, 0, 0, 0);
  const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);

  await prisma.session.upsert({
    where: {
      id_organizationId: {
        id: '00000000-0000-4000-8000-000000000002',
        organizationId: organization.id,
      },
    },
    update: { startsAt, endsAt, capacity: 12, status: 'SCHEDULED' },
    create: {
      id: '00000000-0000-4000-8000-000000000002',
      organizationId: organization.id,
      workshopId: workshop.id,
      venueId: venue.id,
      startsAt,
      endsAt,
      capacity: 12,
    },
  });

  console.info('Seeded sample organization, category, workshop, venue, and session.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
