import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import { AuthError } from '../auth/errors.js';
import type { AuthService } from '../auth/service.js';
import type { CustomerExperienceService } from './service.js';

type Dependencies = {
  authService: AuthService;
  customerService: CustomerExperienceService;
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
    const match = request.header('authorization')?.match(/^Bearer\\s+(.+)$/i);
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

const querySchema = z.object({
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  pageSize: z.coerce.number().int().positive().max(48).default(12),
  status: z.enum(['CONFIRMED', 'CANCELLED', 'ATTENDED', 'NO_SHOW', 'EXPIRED']).optional(),
});

export function createCustomerRouter({
  authService,
  customerService,
}: Dependencies): Router {
  const router = Router();
  router.use(requireAuth(authService));

  router.get(
    '/me/reservations',
    asyncRoute(async (request, response) => {
      const parsed = querySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new AuthError(
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'The query is invalid.',
        );
      }
      const { status, ...pagination } = parsed.data;
      const result = await customerService.listReservations(request.auth!.userId, {
        ...pagination,
        ...(status === undefined ? {} : { status }),
      });
      response.status(200).json(result);
    }),
  );

  return router;
}
