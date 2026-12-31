import { prisma } from '../db/client.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const emailInput = args.find((argument) => !argument.startsWith('--'));
  const reactivate = args.includes('--reactivate');
  const revoke = args.includes('--revoke');
  if (!emailInput) {
    throw new Error(
      'Usage: pnpm --filter @workshopos/api platform-admin:grant -- user@example.com [--reactivate|--revoke]',
    );
  }

  const email = emailInput.trim().toLowerCase();
  if (reactivate && revoke) throw new Error('Choose either --reactivate or --revoke, not both.');

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new Error(
      'The target account does not exist. Register the account before granting platform access.',
    );
  }
  if (user.status !== 'ACTIVE') {
    throw new Error('A suspended user cannot receive an active platform administrator grant.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(20261228, 10)::text AS lock_acquired`;
    const existing = await tx.platformAdminGrant.findUnique({ where: { userId: user.id } });

    if (revoke) {
      if (!existing || existing.status !== 'ACTIVE') {
        console.info('The account does not have an active platform administrator grant.');
        return;
      }
      const remainingAdmins = await tx.platformAdminGrant.count({
        where: {
          id: { not: existing.id },
          status: 'ACTIVE',
          user: { is: { status: 'ACTIVE' } },
        },
      });
      if (remainingAdmins === 0) {
        throw new Error('The last active platform administrator grant cannot be revoked.');
      }
      await tx.platformAdminGrant.update({
        where: { id: existing.id },
        data: { status: 'SUSPENDED', revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'PLATFORM_ADMIN_GRANT_REVOKED',
          targetType: 'PLATFORM_ADMIN_GRANT',
          targetId: existing.id,
          metadata: { email, provisioningMethod: 'controlled_cli' },
        },
      });
      return;
    }

    if (existing?.status === 'ACTIVE') {
      console.info('The account already has an active platform administrator grant.');
      return;
    }
    if (existing?.status === 'SUSPENDED' && !reactivate) {
      throw new Error(
        'The existing grant is suspended. Pass --reactivate only after an explicit security review.',
      );
    }

    const grant = existing
      ? await tx.platformAdminGrant.update({
          where: { id: existing.id },
          data: { status: 'ACTIVE', grantedAt: new Date(), revokedAt: null },
        })
      : await tx.platformAdminGrant.create({
          data: { userId: user.id, status: 'ACTIVE' },
        });

    await tx.auditLog.create({
      data: {
        actorUserId: user.id,
        action: existing ? 'PLATFORM_ADMIN_GRANT_REACTIVATED' : 'PLATFORM_ADMIN_GRANT_PROVISIONED',
        targetType: 'PLATFORM_ADMIN_GRANT',
        targetId: grant.id,
        metadata: { email, provisioningMethod: 'controlled_cli' },
      },
    });
  });

  console.info(
    (revoke
      ? 'Platform administrator grant revocation completed for '
      : 'Platform administrator provisioning completed for ') +
      email +
      '.',
  );
}

await prisma.$connect();
try {
  await main();
} finally {
  await prisma.$disconnect();
}
