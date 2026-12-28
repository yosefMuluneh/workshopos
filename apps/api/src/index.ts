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
import { env } from './config/env.js';
import { prisma } from './db/client.js';

async function start(): Promise<void> {
  await prisma.$connect();

  const redis = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  await redis.connect();

  const authService = new AuthService(
    prisma,
    {
      accessTokenSecret: env.AUTH_ACCESS_TOKEN_SECRET,
      accessTokenTtlSeconds: env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
      refreshTokenTtlDays: env.AUTH_REFRESH_TOKEN_TTL_DAYS,
      passwordResetTtlMinutes: env.AUTH_PASSWORD_RESET_TTL_MINUTES,
      tokenEncryptionKey: Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
    },
    env.NODE_ENV === 'development'
      ? (email, token) => {
          console.info(
            '[DEV ONLY] Password reset for ' +
              email +
              ': ' +
              env.CORS_ORIGIN +
              '/reset-password?token=' +
              token,
          );
        }
      : undefined,
  );

  const organizationService = new OrganizationService(prisma, Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'));
  const operationsService = new WorkshopOperationsService(prisma);
  const publicExperienceService = new PublicExperienceService(prisma);
  const customerService = new CustomerExperienceService(prisma);
  const reservationService = new ReservationService(prisma);
  const workspaceService = new OrganizationWorkspaceService(prisma);

  const app = createApp({
    corsOrigin: env.CORS_ORIGIN,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
    checkRedis: async () => {
      await redis.ping();
    },
    authService,
    organizationService,
    operationsService,
    publicExperienceService,
    customerService,
    reservationService,
    workspaceService,
    authRateLimiters: createAuthRateLimiters(redis),
    secureCookies: env.NODE_ENV === 'production',
    refreshTokenTtlDays: env.AUTH_REFRESH_TOKEN_TTL_DAYS,
  });

  const server = app.listen(env.API_PORT, '0.0.0.0', () => {
    console.info('WorkshopOS API listening on port ' + env.API_PORT);
  });

  async function shutdown(signal: string): Promise<void> {
    console.info('Received ' + signal + '; shutting down.');
    server.close(async (error) => {
      if (error) {
        console.error('HTTP server shutdown failed', error);
        process.exitCode = 1;
      }
      await Promise.all([prisma.$disconnect(), redis.quit()]);
    });
  }

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

void start().catch(async (error: unknown) => {
  console.error('WorkshopOS API failed to start', {
    errorName: error instanceof Error ? error.name : 'UnknownError',
  });
  await prisma.$disconnect();
  process.exitCode = 1;
});
