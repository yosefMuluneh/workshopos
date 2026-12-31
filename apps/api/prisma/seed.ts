import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const defaultCategories = [
    { name: 'Creative Arts', slug: 'creative-arts', description: 'Hands-on creative workshops.' },
    { name: 'Art & Crafts', slug: 'art-crafts', description: 'Practical art and craft workshops.' },
    { name: 'Painting', slug: 'painting', description: 'Painting techniques and practice.' },
    {
      name: 'Pottery & Ceramics',
      slug: 'pottery-ceramics',
      description: 'Clay, pottery, and ceramics.',
    },
    { name: 'Photography', slug: 'photography', description: 'Photography skills and techniques.' },
    { name: 'Cooking', slug: 'cooking', description: 'Cooking classes and food skills.' },
    { name: 'Baking', slug: 'baking', description: 'Baking, pastry, and desserts.' },
    { name: 'Music', slug: 'music', description: 'Music lessons and workshops.' },
    { name: 'Dance', slug: 'dance', description: 'Dance classes and movement.' },
    { name: 'Design', slug: 'design', description: 'Creative and digital design.' },
    { name: 'Technology', slug: 'technology', description: 'Technology and digital skills.' },
    { name: 'Programming', slug: 'programming', description: 'Coding and software workshops.' },
    { name: 'Business', slug: 'business', description: 'Entrepreneurship and business skills.' },
    { name: 'Wellness', slug: 'wellness', description: 'Wellbeing and personal development.' },
    { name: 'Fitness', slug: 'fitness', description: 'Movement and fitness workshops.' },
    { name: 'Writing', slug: 'writing', description: 'Creative and professional writing.' },
    { name: 'Gardening', slug: 'gardening', description: 'Gardening and plant care.' },
    { name: 'Language', slug: 'language', description: 'Language learning and practice.' },
  ];

  for (const item of defaultCategories) {
    await prisma.category.upsert({
      where: { slug: item.slug },
      update: { name: item.name, description: item.description, isActive: true },
      create: item,
    });
  }

  const category = await prisma.category.findUniqueOrThrow({
    where: { slug: 'creative-arts' },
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
