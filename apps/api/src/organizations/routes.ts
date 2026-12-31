import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import { AuthError } from '../auth/errors.js';
import type { AuthService } from '../auth/service.js';
import type { AuthRateLimiters } from '../auth/rate-limit.js';
import type { OrganizationService, OrganizationRole } from './service.js';

type Dependencies = {
  authService: AuthService;
  organizationService: OrganizationService;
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

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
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
const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});
const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
const invitationSchema = z.object({
  email: z.string().trim().email().max(320),
  role: z.enum(['ADMIN', 'WORKSHOP_MANAGER', 'STAFF']),
});
const acceptInvitationSchema = z.object({
  token: z.string().min(32).max(256),
});
const roleSchema = z.object({
  role: z.enum(['ADMIN', 'WORKSHOP_MANAGER', 'STAFF']),
});

export function createOrganizationRouter({
  authService,
  organizationService,
  rateLimiters,
}: Dependencies): Router {
  const router = Router();
  const authenticate = requireAuth(authService);

  router.use(authenticate);

  router.post(
    '/',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(createOrganizationSchema, request.body);
      const organization = await organizationService.create(request.auth!.userId, {
        name: input.name,
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      });
      response.status(201).json({ organization });
    }),
  );

  router.get(
    '/',
    asyncRoute(async (request, response) => {
      const organizations = await organizationService.listForUser(request.auth!.userId);
      response.status(200).json({ organizations });
    }),
  );

  router.post(
    '/invitations/accept',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parse(acceptInvitationSchema, request.body);
      const membership = await organizationService.acceptInvitation(
        request.auth!.userId,
        input.token,
      );
      response.status(200).json({ membership });
    }),
  );

  router.get(
    '/invitations/pending',
    asyncRoute(async (request, response) => {
      const invitations = await organizationService.listPendingInvitationsForUser(
        request.auth!.userId,
      );
      response.status(200).json({ invitations });
    }),
  );

  router.post(
    '/invitations/:invitationId/respond',
    rateLimiters.operations,
    asyncRoute(async (request, response) => {
      const invitationId = parse(idSchema, request.params.invitationId);
      const input = parse(z.object({ decision: z.enum(['ACCEPT', 'DECLINE']) }), request.body);
      const result = await organizationService.respondToInvitation(
        request.auth!.userId,
        invitationId,
        input.decision,
      );
      response.status(200).json({ result });
    }),
  );

  router.get(
    '/:organizationId',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const organization = await organizationService.get(request.auth!.userId, organizationId);
      response.status(200).json({ organization });
    }),
  );

  router.patch(
    '/:organizationId',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const input = parse(updateOrganizationSchema, request.body);
      const organization = await organizationService.update(request.auth!.userId, organizationId, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      });
      response.status(200).json({ organization });
    }),
  );

  router.get(
    '/:organizationId/members',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const members = await organizationService.listMembers(request.auth!.userId, organizationId);
      response.status(200).json({ members });
    }),
  );

  router.patch(
    '/:organizationId/members/:membershipId',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const membershipId = parse(idSchema, request.params.membershipId);
      const input = parse(roleSchema, request.body);
      const membership = await organizationService.changeMemberRole(
        request.auth!.userId,
        organizationId,
        membershipId,
        input.role as Exclude<OrganizationRole, 'OWNER'>,
      );
      response.status(200).json({ membership });
    }),
  );

  router.delete(
    '/:organizationId/members/:membershipId',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const membershipId = parse(idSchema, request.params.membershipId);
      await organizationService.removeMember(request.auth!.userId, organizationId, membershipId);
      response.status(204).end();
    }),
  );

  router.get(
    '/:organizationId/invitations',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const invitations = await organizationService.listInvitations(
        request.auth!.userId,
        organizationId,
      );
      response.status(200).json({ invitations });
    }),
  );

  router.post(
    '/:organizationId/invitations',
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const input = parse(invitationSchema, request.body);
      const result = await organizationService.createInvitation(
        request.auth!.userId,
        organizationId,
        input.email,
        input.role,
      );
      response.status(201).json(result);
    }),
  );

  router.delete(
    '/:organizationId/invitations/:invitationId',
    asyncRoute(async (request, response) => {
      const organizationId = parse(idSchema, request.params.organizationId);
      const invitationId = parse(idSchema, request.params.invitationId);
      await organizationService.revokeInvitation(
        request.auth!.userId,
        organizationId,
        invitationId,
      );
      response.status(204).end();
    }),
  );

  return router;
}
