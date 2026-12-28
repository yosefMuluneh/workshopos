import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import { AuthError } from '../auth/errors.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import type { AuthService } from '../auth/service.js';
import type { OrganizationWorkspaceService } from './service.js';

type Dependencies = {
  authService: AuthService;
  workspaceService: OrganizationWorkspaceService;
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
      response.status(401).json({
        error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' },
      });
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
const reservationListBase = z.object({
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  status: z.enum(['CONFIRMED', 'CANCELLED', 'ATTENDED', 'NO_SHOW', 'EXPIRED']).optional(),
  sessionId: idSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  from: z
    .string()
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .optional(),
  to: z
    .string()
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .optional(),
});
const reservationListQuery = reservationListBase.refine(
  (value) => !value.from || !value.to || value.from <= value.to,
  {
    message: 'The from date must not be later than the to date.',
    path: ['from'],
  },
);
const participantsQuery = reservationListBase
  .omit({ sessionId: true })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'The from date must not be later than the to date.',
    path: ['from'],
  });
const attendanceBody = z.object({
  status: z.enum(['ATTENDED', 'NO_SHOW']),
});

export function createOrganizationWorkspaceRouter({
  authService,
  workspaceService,
  rateLimiters,
}: Dependencies): Router {
  const router = Router({ mergeParams: true });
  router.use(requireAuth(authService));

  router.get(
    '/dashboard',
    asyncRoute(async (request, response) => {
      const dashboard = await workspaceService.getDashboard(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
      );
      response.status(200).json({ dashboard });
    }),
  );

  router.get(
    '/reservations',
    asyncRoute(async (request, response) => {
      const result = await workspaceService.listReservations(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        parse(reservationListQuery, request.query),
      );
      response.status(200).json(result);
    }),
  );

  router.get(
    '/reservations/:reservationId',
    asyncRoute(async (request, response) => {
      const reservation = await workspaceService.getReservation(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        parse(idSchema, request.params.reservationId),
      );
      response.status(200).json({ reservation });
    }),
  );

  router.post(
    '/reservations/:reservationId/cancel',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const reservation = await workspaceService.cancelReservation(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        parse(idSchema, request.params.reservationId),
      );
      response.status(200).json({ reservation });
    }),
  );

  router.get(
    '/sessions/:sessionId/participants',
    asyncRoute(async (request, response) => {
      const result = await workspaceService.listParticipants(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        parse(idSchema, request.params.sessionId),
        parse(participantsQuery, request.query),
      );
      response.status(200).json(result);
    }),
  );

  router.patch(
    '/reservations/:reservationId/attendance',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(attendanceBody, request.body);
      const reservation = await workspaceService.markAttendance(
        request.auth!.userId,
        parse(idSchema, request.params.organizationId),
        parse(idSchema, request.params.reservationId),
        input.status,
      );
      response.status(200).json({ reservation });
    }),
  );

  return router;
}
