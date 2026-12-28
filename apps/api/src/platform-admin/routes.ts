import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import {
  platformAdminListQuerySchema,
  platformAdminReasonRequestSchema,
} from '@workshopos/contracts';
import { z } from 'zod';

import { AuthError } from '../auth/errors.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import type { AuthService } from '../auth/service.js';
import type { PlatformAdminService } from './service.js';

type Dependencies = {
  authService: AuthService;
  platformAdminService: PlatformAdminService;
  rateLimiters: AuthRateLimiters;
};

function asyncRoute(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

function requireAuth(authService: AuthService): RequestHandler {
  return asyncRoute(async (request, response, next) => {
    const match = request.header('authorization')?.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      response
        .status(401)
        .json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' } });
      return;
    }
    try {
      request.auth = await authService.authenticateAccessToken(match[1]!);
      next();
    } catch (error) {
      next(error);
    }
  });
}

function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AuthError(
      400,
      'VALIDATION_ERROR',
      result.error.issues[0]?.message ?? 'The request is invalid.',
    );
  }
  return result.data;
}

const idSchema = z.string().uuid();
const organizationListQuerySchema = platformAdminListQuerySchema.extend({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']).optional(),
});
const userListQuerySchema = platformAdminListQuerySchema.extend({
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

export function createPlatformAdminRouter({
  authService,
  platformAdminService,
  rateLimiters,
}: Dependencies): Router {
  const router = Router();
  router.use(requireAuth(authService));
  router.use(
    asyncRoute(async (request, _response, next) => {
      await platformAdminService.assertPlatformAdmin(request.auth!.userId);
      next();
    }),
  );

  router.get(
    '/metrics',
    asyncRoute(async (_request, response) => {
      response.status(200).json(await platformAdminService.getMetrics());
    }),
  );

  router.get(
    '/organizations',
    asyncRoute(async (request, response) => {
      const input = parse(organizationListQuerySchema, request.query);
      response.status(200).json(await platformAdminService.listOrganizations(input));
    }),
  );

  router.get(
    '/organizations/:organizationId',
    asyncRoute(async (request, response) => {
      const organization = await platformAdminService.getOrganization(
        parse(idSchema, request.params.organizationId),
      );
      response.status(200).json({ organization });
    }),
  );

  router.post(
    '/organizations/:organizationId/suspend',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(platformAdminReasonRequestSchema, request.body);
      const organization = await platformAdminService.suspendOrganization(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        input.reason,
      );
      response.status(200).json({ organization });
    }),
  );

  router.post(
    '/organizations/:organizationId/activate',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(platformAdminReasonRequestSchema, request.body);
      const organization = await platformAdminService.activateOrganization(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        input.reason,
      );
      response.status(200).json({ organization });
    }),
  );

  router.get(
    '/users',
    asyncRoute(async (request, response) => {
      const input = parse(userListQuerySchema, request.query);
      response.status(200).json(await platformAdminService.listUsers(input));
    }),
  );

  router.get(
    '/users/:userId',
    asyncRoute(async (request, response) => {
      const user = await platformAdminService.getUser(parse(idSchema, request.params.userId));
      response.status(200).json({ user });
    }),
  );

  router.post(
    '/users/:userId/suspend',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(platformAdminReasonRequestSchema, request.body);
      const user = await platformAdminService.suspendUser(
        request.auth!.userId,
        parse(idSchema, request.params.userId),
        input.reason,
      );
      response.status(200).json({ user });
    }),
  );

  router.post(
    '/users/:userId/activate',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(platformAdminReasonRequestSchema, request.body);
      const user = await platformAdminService.activateUser(
        request.auth!.userId,
        parse(idSchema, request.params.userId),
        input.reason,
      );
      response.status(200).json({ user });
    }),
  );

  return router;
}
