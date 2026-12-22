import { randomBytes, timingSafeEqual } from 'node:crypto';

import type { CookieOptions, NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import {
  authForgotPasswordRequestSchema,
  authLoginRequestSchema,
  authRegisterRequestSchema,
  authResetPasswordRequestSchema,
} from '@workshopos/contracts';

import { AuthError } from './errors.js';
import type { AuthRateLimiters } from './rate-limit.js';
import type { AuthService } from './service.js';

export const REFRESH_COOKIE = 'workshopos_refresh';
export const CSRF_COOKIE = 'workshopos_csrf';
const AUTH_COOKIE_PATH = '/api/v1/auth';

type RouterDependencies = {
  authService: AuthService;
  rateLimiters: AuthRateLimiters;
  corsOrigin: string;
  secureCookies: boolean;
  refreshTokenTtlDays: number;
};

const sessionIdSchema = z.string().uuid();

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new AuthError(
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'The request body is invalid.',
    );
  }
  return parsed.data;
}

function asyncRoute(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

function cookieOptions(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: AUTH_COOKIE_PATH,
  };
}

function setSessionCookies(
  response: Response,
  refreshToken: string,
  secure: boolean,
  refreshTokenTtlDays: number,
): string {
  const csrfToken = randomBytes(32).toString('base64url');
  const maxAge = refreshTokenTtlDays * 86_400_000;

  response.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieOptions(secure),
    maxAge,
  });
  response.cookie(CSRF_COOKIE, csrfToken, {
    ...cookieOptions(secure),
    httpOnly: false,
    path: '/',
    maxAge,
  });
  return csrfToken;
}

function clearSessionCookies(response: Response, secure: boolean): void {
  response.clearCookie(REFRESH_COOKIE, cookieOptions(secure));
  response.clearCookie(CSRF_COOKIE, {
    ...cookieOptions(secure),
    httpOnly: false,
    path: '/',
  });
}

function requireTrustedOrigin(corsOrigin: string): RequestHandler {
  return (request, response, next) => {
    if (request.header('origin') !== corsOrigin) {
      response.status(403).json({
        error: { code: 'CSRF_ORIGIN_REJECTED', message: 'The request origin is not allowed.' },
      });
      return;
    }
    next();
  };
}

const requireCsrf: RequestHandler = (request, response, next) => {
  const cookieToken = request.cookies?.[CSRF_COOKIE];
  const headerToken = request.header('x-csrf-token');
  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length !== headerToken.length ||
    !timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
  ) {
    response.status(403).json({
      error: { code: 'CSRF_TOKEN_REJECTED', message: 'The CSRF token is missing or invalid.' },
    });
    return;
  }
  next();
};

function requireAuth(authService: AuthService): RequestHandler {
  return asyncRoute(async (request, response, next) => {
    const authorization = request.header('authorization');
    const match = authorization?.match(/^Bearer\s+(.+)$/i);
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

export function createAuthRouter({
  authService,
  rateLimiters,
  corsOrigin,
  secureCookies,
  refreshTokenTtlDays,
}: RouterDependencies): Router {
  const router = Router();
  const trustedCookieMutation = [requireTrustedOrigin(corsOrigin), requireCsrf];

  router.post(
    '/register',
    requireTrustedOrigin(corsOrigin),
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parseBody(authRegisterRequestSchema, request.body);
      const result = await authService.register(input);
      const csrfToken = setSessionCookies(
        response,
        result.refreshToken,
        secureCookies,
        refreshTokenTtlDays,
      );
      response.status(201).json({ user: result.user, accessToken: result.accessToken, csrfToken });
    }),
  );

  router.post(
    '/login',
    requireTrustedOrigin(corsOrigin),
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const input = parseBody(authLoginRequestSchema, request.body);
      const result = await authService.login(input.email, input.password);
      const csrfToken = setSessionCookies(
        response,
        result.refreshToken,
        secureCookies,
        refreshTokenTtlDays,
      );
      response.status(200).json({ user: result.user, accessToken: result.accessToken, csrfToken });
    }),
  );

  router.post(
    '/refresh',
    ...trustedCookieMutation,
    rateLimiters.standard,
    asyncRoute(async (request, response) => {
      const refreshToken = request.cookies?.[REFRESH_COOKIE];
      if (typeof refreshToken !== 'string') {
        throw new AuthError(
          401,
          'INVALID_REFRESH_TOKEN',
          'The refresh session is no longer valid.',
        );
      }
      const result = await authService.refresh(refreshToken);
      const csrfToken = setSessionCookies(
        response,
        result.refreshToken,
        secureCookies,
        refreshTokenTtlDays,
      );
      response.status(200).json({ user: result.user, accessToken: result.accessToken, csrfToken });
    }),
  );

  router.post(
    '/logout',
    ...trustedCookieMutation,
    asyncRoute(async (request, response) => {
      const refreshToken = request.cookies?.[REFRESH_COOKIE];
      await authService.revokeRefreshToken(
        typeof refreshToken === 'string' ? refreshToken : undefined,
      );
      clearSessionCookies(response, secureCookies);
      response.status(204).end();
    }),
  );

  const authenticate = requireAuth(authService);

  router.post(
    '/logout-all',
    ...trustedCookieMutation,
    authenticate,
    asyncRoute(async (request, response) => {
      await authService.revokeAllSessions(request.auth!.userId);
      clearSessionCookies(response, secureCookies);
      response.status(204).end();
    }),
  );

  router.get('/me', authenticate, (request, response) => {
    const principal = request.auth!;
    response.status(200).json({
      user: {
        id: principal.userId,
        email: principal.email,
        displayName: principal.displayName,
      },
    });
  });

  router.get(
    '/sessions',
    authenticate,
    asyncRoute(async (request, response) => {
      const sessions = await authService.listSessions(
        request.auth!.userId,
        request.auth!.sessionId,
      );
      response.status(200).json({ sessions });
    }),
  );

  router.delete(
    '/sessions/:sessionId',
    authenticate,
    asyncRoute(async (request, response) => {
      const parsedId = sessionIdSchema.safeParse(request.params.sessionId);
      if (!parsedId.success) {
        throw new AuthError(400, 'VALIDATION_ERROR', 'The session ID is invalid.');
      }
      const revoked = await authService.revokeSession(
        request.auth!.userId,
        parsedId.data,
      );
      if (!revoked) {
        throw new AuthError(404, 'SESSION_NOT_FOUND', 'The session was not found.');
      }
      response.status(204).end();
    }),
  );

  router.post(
    '/password/forgot',
    rateLimiters.recovery,
    asyncRoute(async (request, response) => {
      const input = parseBody(authForgotPasswordRequestSchema, request.body);
      await authService.requestPasswordReset(input.email);
      response.status(202).json({
        message: 'If an account exists for that email, password reset instructions will be sent.',
      });
    }),
  );

  router.post(
    '/password/reset',
    rateLimiters.recovery,
    asyncRoute(async (request, response) => {
      const input = parseBody(authResetPasswordRequestSchema, request.body);
      await authService.resetPassword(input.token, input.password);
      response.status(200).json({ message: 'Password has been reset. Please sign in again.' });
    }),
  );

  return router;
}
