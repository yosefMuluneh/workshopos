import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import { AuthError } from '../auth/errors.js';
import type { PublicExperienceService } from './service.js';

function asyncRoute(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  pageSize: z.coerce.number().int().positive().max(48).default(12),
});

export function createPublicRouter(service: PublicExperienceService): Router {
  const router = Router();

  router.get(
    '/workshop-categories',
    asyncRoute(async (_request, response) => {
      response.status(200).json(await service.listCategories());
    }),
  );

  router.get(
    '/workshops',
    asyncRoute(async (request, response) => {
      const parsed = querySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new AuthError(
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'The query is invalid.',
        );
      }
      const { q, category, ...pagination } = parsed.data;
      response.status(200).json(
        await service.listWorkshops({
          ...pagination,
          ...(q === undefined ? {} : { q }),
          ...(category === undefined ? {} : { category }),
        }),
      );
    }),
  );

  router.get(
    '/workshops/:organizationSlug/:workshopSlug',
    asyncRoute(async (request, response) => {
      const slugSchema = z.string().trim().min(1).max(100);
      const organizationSlug = slugSchema.safeParse(request.params.organizationSlug);
      const workshopSlug = slugSchema.safeParse(request.params.workshopSlug);
      if (!organizationSlug.success || !workshopSlug.success) {
        throw new AuthError(400, 'VALIDATION_ERROR', 'The workshop URL is invalid.');
      }
      response.status(200).json({
        workshop: await service.getWorkshop(organizationSlug.data, workshopSlug.data),
      });
    }),
  );

  return router;
}
