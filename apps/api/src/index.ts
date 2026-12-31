import { Redis } from 'ioredis';

import { createApp } from './app.js';
import { createAuthRateLimiters } from './auth/rate-limit.js';
import { AuthService } from './auth/service.js';
import { OrganizationService } from './organizations/service.js';
import { WorkshopOperationsService } from './operations/service.js';
import { PublicExperienceService } from './public/service.js';
import { CustomerExperienceService } from './customer/service.js';
import { ReservationService } from './customer/reservations.service.js';
import { OrganizationWorkspaceService } from './workspace/service.js';
import { PlatformAdminService } from './platform-admin/service.js';
import { env } from './config/env.js';
import { prisma } from './db/client.js';

async function start(): Promise<void> {
  await prisma.$connect();

  const redis = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  await redis.connect();

  const authService = new AuthService(prisma, {
    accessTokenSecret: env.AUTH_ACCESS_TOKEN_SECRET,
    accessTokenTtlSeconds: env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenTtlDays: env.AUTH_REFRESH_TOKEN_TTL_DAYS,
    passwordResetTtlMinutes: env.AUTH_PASSWORD_RESET_TTL_MINUTES,
    tokenEncryptionKey: Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
  });

  const organizationService = new OrganizationService(
    prisma,
    Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
  );
  const operationsService = new WorkshopOperationsService(prisma);
  const publicExperienceService = new PublicExperienceService(prisma);
  const customerService = new CustomerExperienceService(prisma);
  const reservationService = new ReservationService(prisma);
  const workspaceService = new OrganizationWorkspaceService(prisma);
  const platformAdminService = new PlatformAdminService(prisma);

  const app = createApp({
    corsOrigin: env.CORS_ORIGIN,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
    checkRedis: async () => {
      await redis.ping();
    },
    checkWorker: async () => {
      const activeWorkers = await prisma.workerHeartbeat.count({
        where: {
          status: 'RUNNING',
          lastSeenAt: {
            gt: new Date(Date.now() - env.WORKER_HEARTBEAT_MAX_AGE_SECONDS * 1000),
          },
        },
      });
      if (activeWorkers === 0) {
        throw new Error('No healthy background worker heartbeat was found.');
      }
    },
    authService,
    organizationService,
    operationsService,
    publicExperienceService,
    customerService,
    reservationService,
    workspaceService,
    platformAdminService,
    authRateLimiters: createAuthRateLimiters(redis),
    secureCookies:
      env.AUTH_COOKIE_SECURE === undefined
        ? env.NODE_ENV === 'production'
        : env.AUTH_COOKIE_SECURE === 'true',
    refreshTokenTtlDays: env.AUTH_REFRESH_TOKEN_TTL_DAYS,
  });

  const server = app.listen(env.API_PORT, '0.0.0.0', () => {
    console.info(
      JSON.stringify({ level: 'info', event: 'api.server.started', port: env.API_PORT }),
    );
  });

  async function shutdown(signal: string): Promise<void> {
    console.info(JSON.stringify({ level: 'info', event: 'api.server.shutdown_started', signal }));
    server.close(async (error) => {
      if (error) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'api.server.shutdown_failed',
            errorName: error.name,
          }),
        );
        process.exitCode = 1;
      }
      await Promise.all([prisma.$disconnect(), redis.quit()]);
    });
  }

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

void start().catch(async (error: unknown) => {
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'api.server.start_failed',
      errorName: error instanceof Error ? error.name : 'UnknownError',
    }),
  );
  await prisma.$disconnect();
  process.exitCode = 1;
});
