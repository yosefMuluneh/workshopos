import { randomUUID } from 'node:crypto';

import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Application, type ErrorRequestHandler } from 'express';
import helmet from 'helmet';

import { AuthError } from './auth/errors.js';
import { createAuthRouter } from './auth/routes.js';
import type { AuthRateLimiters } from './auth/rate-limit.js';
import type { AuthService } from './auth/service.js';
import { createOrganizationRouter } from './organizations/routes.js';
import type { OrganizationService } from './organizations/service.js';
import { createOperationsRouter } from './operations/routes.js';
import type { WorkshopOperationsService } from './operations/service.js';
import { createPublicRouter } from './public/routes.js';
import type { PublicExperienceService } from './public/service.js';
import { createCustomerRouter } from './customer/routes.js';
import type { CustomerExperienceService } from './customer/service.js';
import type { ReservationService } from './customer/reservations.service.js';
import { createOrganizationWorkspaceRouter } from './workspace/routes.js';
import type { OrganizationWorkspaceService } from './workspace/service.js';
import { createPlatformAdminRouter } from './platform-admin/routes.js';
import type { PlatformAdminService } from './platform-admin/service.js';

type AppDependencies = {
  checkDatabase: () => Promise<void>;
  checkRedis?: () => Promise<void>;
  checkWorker?: () => Promise<void>;
  corsOrigin?: string;
  trustProxyHops?: number;
  authService?: AuthService;
  organizationService?: OrganizationService;
  operationsService?: WorkshopOperationsService;
  publicExperienceService?: PublicExperienceService;
  customerService?: CustomerExperienceService;
  reservationService?: ReservationService;
  workspaceService?: OrganizationWorkspaceService;
  platformAdminService?: PlatformAdminService;
  authRateLimiters?: AuthRateLimiters;
  secureCookies?: boolean;
  refreshTokenTtlDays?: number;
  healthCheckTimeoutMs?: number;
};

const passThrough: AuthRateLimiters = {
  standard: (_request, _response, next) => next(),
  recovery: (_request, _response, next) => next(),
  operations: (_request, _response, next) => next(),
};

async function runHealthCheck(
  check: () => Promise<void>,
  timeoutMs: number,
): Promise<'ok' | 'unavailable'> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      check(),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Health check timed out.')), timeoutMs);
      }),
    ]);
    return 'ok';
  } catch {
    return 'unavailable';
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export function isEmailUniqueConflict(error: unknown): boolean {
  const prismaError =
    typeof error === 'object' && error !== null
      ? (error as {
          code?: unknown;
          meta?: {
            target?: unknown;
            driverAdapterError?: {
              cause?: {
                constraint?: { index?: unknown };
              };
            };
          };
        })
      : null;

  const uniqueTarget = prismaError?.meta?.target;
  const adapterConstraint = prismaError?.meta?.driverAdapterError?.cause?.constraint?.index;

  return (
    prismaError?.code === 'P2002' &&
    ((Array.isArray(uniqueTarget) && uniqueTarget.includes('email')) ||
      uniqueTarget === 'users_email_key' ||
      adapterConstraint === 'users_email_key')
  );
}

export function createApp({
  checkDatabase,
  checkRedis = async () => undefined,
  checkWorker = async () => undefined,
  corsOrigin = 'http://localhost:3000',
  trustProxyHops = 0,
  authService,
  organizationService,
  operationsService,
  publicExperienceService,
  customerService,
  reservationService,
  workspaceService,
  platformAdminService,
  authRateLimiters = passThrough,
  secureCookies = false,
  refreshTokenTtlDays = 30,
  healthCheckTimeoutMs = 2_000,
}: AppDependencies): Application {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', trustProxyHops);
  app.use(helmet());
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use((request, response, next) => {
    const suppliedRequestId = request.header('x-request-id');
    const requestId =
      suppliedRequestId && /^[A-Za-z0-9._-]{1,100}$/.test(suppliedRequestId)
        ? suppliedRequestId
        : randomUUID();
    response.setHeader('x-request-id', requestId);

    const startedAt = process.hrtime.bigint();
    response.once('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      console.info(
        JSON.stringify({
          level: 'info',
          event: 'http.request.completed',
          requestId,
          method: request.method,
          path: request.path,
          statusCode: response.statusCode,
          durationMs: Math.round(durationMs * 100) / 100,
        }),
      );
    });

    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/', (_request, response) => {
    response.status(200).json({ name: 'WorkshopOS API', status: 'ok' });
  });

  app.get('/health/live', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.get('/health/ready', async (_request, response) => {
    const [database, redis, worker] = await Promise.all([
      runHealthCheck(checkDatabase, healthCheckTimeoutMs),
      runHealthCheck(checkRedis, healthCheckTimeoutMs),
      runHealthCheck(checkWorker, healthCheckTimeoutMs),
    ]);
    const checks = { database, redis, worker };
    const ready = database === 'ok' && redis === 'ok' && worker === 'ok';
    response.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      checks,
    });
  });

  if (publicExperienceService) {
    app.use('/api/v1', createPublicRouter(publicExperienceService));
  }

  if (authService) {
    app.use(
      '/api/v1/auth',
      createAuthRouter({
        authService,
        rateLimiters: authRateLimiters,
        corsOrigin,
        secureCookies,
        refreshTokenTtlDays,
      }),
    );
  }

  if (authService && organizationService) {
    app.use(
      '/api/v1/organizations',
      createOrganizationRouter({
        authService,
        organizationService,
        rateLimiters: authRateLimiters,
      }),
    );
  }

  if (authService && customerService) {
    app.use(
      '/api/v1',
      createCustomerRouter({
        authService,
        customerService,
        ...(reservationService ? { reservationService } : {}),
        reservationRateLimiter: authRateLimiters.standard,
      }),
    );
  }

  if (authService && workspaceService) {
    app.use(
      '/api/v1/organizations/:organizationId/workspace',
      createOrganizationWorkspaceRouter({
        authService,
        workspaceService,
        rateLimiters: authRateLimiters,
      }),
    );
  }

  if (authService && platformAdminService) {
    app.use(
      '/api/v1/platform',
      createPlatformAdminRouter({
        authService,
        platformAdminService,
        rateLimiters: authRateLimiters,
      }),
    );
  }

  if (authService && operationsService) {
    app.use(
      '/api/v1',
      createOperationsRouter({ authService, operationsService, rateLimiters: authRateLimiters }),
    );
  }

  app.use((_request, response) => {
    response.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
      },
    });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.parse.failed'
    ) {
      response.status(400).json({
        error: { code: 'INVALID_JSON', message: 'The request body must be valid JSON.' },
      });
      return;
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      response.status(413).json({
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' },
      });
      return;
    }

    if (error instanceof AuthError) {
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
      return;
    }

    const isEmailUniqueConflictResult = isEmailUniqueConflict(error);

    if (isEmailUniqueConflictResult) {
      response.status(409).json({
        error: { code: 'RESOURCE_CONFLICT', message: 'An account with that email already exists.' },
      });
      return;
    }

    console.error(
      JSON.stringify({
        level: 'error',
        event: 'http.request.failed',
        errorName: error instanceof Error ? error.name : 'UnknownError',
        requestId: response.getHeader('x-request-id'),
        method: request.method,
        path: request.path,
      }),
    );
    response.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
  };

  app.use(errorHandler);
  return app;
}
