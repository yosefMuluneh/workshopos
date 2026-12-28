import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import { createCustomerReservationRequestSchema } from '@workshopos/contracts';

import { AuthError } from '../auth/errors.js';
import type { AuthService } from '../auth/service.js';
import type { CustomerExperienceService } from './service.js';
import type { ReservationService } from './reservations.service.js';

type Dependencies = {
  authService: AuthService;
  customerService: CustomerExperienceService;
  reservationService?: ReservationService;
  reservationRateLimiter?: RequestHandler;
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

const querySchema = z.object({
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  pageSize: z.coerce.number().int().positive().max(48).default(12),
  status: z.enum(['CONFIRMED', 'CANCELLED', 'ATTENDED', 'NO_SHOW', 'EXPIRED']).optional(),
});
const createReservationSchema = createCustomerReservationRequestSchema;
const reservationIdSchema = z.string().uuid();
const idempotencyKeySchema = z.string().regex(/^[\x21-\x7E]{1,128}$/);

export function createCustomerRouter({
  authService,
  customerService,
  reservationService,
  reservationRateLimiter,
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

  if (reservationService) {
    router.post(
      '/me/reservations',
      reservationRateLimiter ?? ((_request, _response, next) => next()),
      asyncRoute(async (request, response) => {
        const input = createReservationSchema.safeParse(request.body);
        if (!input.success) {
          throw new AuthError(
            400,
            'VALIDATION_ERROR',
            input.error.issues[0]?.message ?? 'The request body is invalid.',
          );
        }
        const idempotencyKey = idempotencyKeySchema.safeParse(
          request.header('idempotency-key'),
        );
        if (!idempotencyKey.success) {
          throw new AuthError(
            400,
            'INVALID_IDEMPOTENCY_KEY',
            'A valid Idempotency-Key header is required.',
          );
        }
        const result = await reservationService.createReservation(
          request.auth!.userId,
          input.data,
          idempotencyKey.data,
        );
        response.status(201).json(result);
      }),
    );

    router.post(
      '/me/reservations/:reservationId/cancel',
      asyncRoute(async (request, response) => {
        const parsedId = reservationIdSchema.safeParse(request.params.reservationId);
        if (!parsedId.success) {
          throw new AuthError(400, 'VALIDATION_ERROR', 'The reservation ID must be a UUID.');
        }
        const reservation = await reservationService.cancelReservation(
          request.auth!.userId,
          parsedId.data,
        );
        response.status(200).json({ reservation });
      }),
    );
  }

  return router;
}
