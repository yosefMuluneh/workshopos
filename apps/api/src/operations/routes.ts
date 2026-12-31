import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import { AuthError } from '../auth/errors.js';
import type { AuthService } from '../auth/service.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import type { WorkshopOperationsService } from './service.js';

type Dependencies = {
  authService: AuthService;
  operationsService: WorkshopOperationsService;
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
  if (!result.success)
    throw new AuthError(
      400,
      'VALIDATION_ERROR',
      result.error.issues[0]?.message ?? 'The request is invalid.',
    );
  return result.data;
}

const id = z.string().uuid();
const date = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));
const workshopFields = z.object({
  title: z.string().trim().min(3).max(180),
  slug: z.string().trim().min(2).max(100).optional(),
  summary: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().max(20000).nullable().optional(),
  categoryId: id.nullable().optional(),
  categoryName: z.string().trim().min(1).max(100).optional(),
  visibility: z.enum(['PUBLIC', 'UNLISTED']).optional(),
});
const workshopCreate = workshopFields.refine(
  (value) => !(value.categoryId && value.categoryName), {
  message: 'Choose an existing category or enter a new one, not both.',
  path: ['categoryName'],
});
const workshopUpdate = workshopFields
  .partial()
  .refine((value) => !(value.categoryId && value.categoryName), {
    message: 'Choose an existing category or enter a new one, not both.',
    path: ['categoryName'],
  })
  .refine((value) => Object.keys(value).length > 0);
const venueCreate = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().max(500).nullable().optional(),
  timezone: z.string().trim().max(64).nullable().optional(),
});
const venueUpdate = venueCreate.partial().refine((value) => Object.keys(value).length > 0);
const sessionCreate = z.object({
  workshopId: id,
  venueId: id.nullable().optional(),
  title: z.string().trim().max(180).nullable().optional(),
  startsAt: date,
  endsAt: date,
  bookingOpensAt: date.nullable().optional(),
  bookingClosesAt: date.nullable().optional(),
  capacity: z.number().int().positive().max(100000),
});
const sessionUpdate = sessionCreate
  .omit({ workshopId: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0);

export function createOperationsRouter({
  authService,
  operationsService,
  rateLimiters,
}: Dependencies): Router {
  const router = Router();
  router.get(
    '/categories',
    asyncRoute(async (_request, response) => {
      response.status(200).json({ categories: await operationsService.listCategories() });
    }),
  );

  const org = Router({ mergeParams: true });
  org.use(requireAuth(authService));

  org.get(
    '/workshops',
    asyncRoute(async (req, res) => {
      res.status(200).json({
        workshops: await operationsService.listWorkshops(
          req.auth!.userId,
          parse(id, req.params.organizationId),
        ),
      });
    }),
  );
  org.post(
    '/workshops',
    rateLimiters.operations,
    asyncRoute(async (req, res) => {
      const input = parse(workshopCreate, req.body);
      const workshop = await operationsService.createWorkshop(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        input,
      );
      res.status(201).json({ workshop });
    }),
  );
  org.get(
    '/workshops/:workshopId',
    asyncRoute(async (req, res) => {
      const workshop = await operationsService.getWorkshop(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.workshopId),
      );
      res.status(200).json({ workshop });
    }),
  );
  org.patch(
    '/workshops/:workshopId',
    asyncRoute(async (req, res) => {
      const input = parse(workshopUpdate, req.body);
      const workshop = await operationsService.updateWorkshop(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.workshopId),
        input,
      );
      res.status(200).json({ workshop });
    }),
  );
  org.post(
    '/workshops/:workshopId/publish',
    asyncRoute(async (req, res) => {
      const workshop = await operationsService.publishWorkshop(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.workshopId),
      );
      res.status(200).json({ workshop });
    }),
  );
  org.post(
    '/workshops/:workshopId/archive',
    asyncRoute(async (req, res) => {
      const workshop = await operationsService.archiveWorkshop(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.workshopId),
      );
      res.status(200).json({ workshop });
    }),
  );

  org.get(
    '/venues',
    asyncRoute(async (req, res) => {
      res.status(200).json({
        venues: await operationsService.listVenues(
          req.auth!.userId,
          parse(id, req.params.organizationId),
        ),
      });
    }),
  );
  org.post(
    '/venues',
    rateLimiters.operations,
    asyncRoute(async (req, res) => {
      const venue = await operationsService.createVenue(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(venueCreate, req.body),
      );
      res.status(201).json({ venue });
    }),
  );
  org.patch(
    '/venues/:venueId',
    asyncRoute(async (req, res) => {
      const venue = await operationsService.updateVenue(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.venueId),
        parse(venueUpdate, req.body),
      );
      res.status(200).json({ venue });
    }),
  );
  org.post(
    '/venues/:venueId/deactivate',
    asyncRoute(async (req, res) => {
      const result = await operationsService.deactivateVenue(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.venueId),
      );
      res.status(200).json({ venue: result });
    }),
  );

  org.get(
    '/sessions',
    asyncRoute(async (req, res) => {
      const workshopId =
        req.query.workshopId === undefined ? undefined : parse(id, req.query.workshopId);
      const sessions = await operationsService.listSessions(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        workshopId,
      );
      res.status(200).json({ sessions });
    }),
  );
  org.post(
    '/sessions',
    rateLimiters.operations,
    asyncRoute(async (req, res) => {
      const session = await operationsService.createSession(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(sessionCreate, req.body),
      );
      res.status(201).json({ session });
    }),
  );
  org.patch(
    '/sessions/:sessionId',
    asyncRoute(async (req, res) => {
      const session = await operationsService.updateSession(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.sessionId),
        parse(sessionUpdate, req.body),
      );
      res.status(200).json({ session });
    }),
  );
  org.post(
    '/sessions/:sessionId/cancel',
    asyncRoute(async (req, res) => {
      const session = await operationsService.cancelSession(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.sessionId),
      );
      res.status(200).json({ session });
    }),
  );
  org.post(
    '/sessions/:sessionId/complete',
    asyncRoute(async (req, res) => {
      const session = await operationsService.completeSession(
        req.auth!.userId,
        parse(id, req.params.organizationId),
        parse(id, req.params.sessionId),
      );
      res.status(200).json({ session });
    }),
  );

  router.use('/organizations/:organizationId', org);
  return router;
}
