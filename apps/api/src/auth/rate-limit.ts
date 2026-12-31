import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { Redis } from 'ioredis';
import { RedisStore } from 'rate-limit-redis';

export type AuthRateLimiters = {
  standard: RequestHandler;
  recovery: RequestHandler;
  operations: RequestHandler;
};

export function createAuthRateLimiters(
  redis: Redis,
  keyPrefix = 'workshopos:auth',
): AuthRateLimiters {
  const sendCommand = (...args: string[]) =>
    redis.call(args[0] ?? '', ...args.slice(1)) as Promise<number>;

  const standard = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: new RedisStore({ sendCommand, prefix: keyPrefix + ':standard:' }),
    handler: (_request, response) => {
      response.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication attempts. Try again later.',
        },
      });
    },
  });

  const recovery = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: new RedisStore({ sendCommand, prefix: keyPrefix + ':recovery:' }),
    handler: (_request, response) => {
      response.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many recovery attempts. Try again later.',
        },
      });
    },
  });

  const operations = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: new RedisStore({ sendCommand, prefix: keyPrefix + ':operations:' }),
    handler: (_request, response) => {
      response.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many workspace changes. Please wait a moment and try again.',
        },
      });
    },
  });

  return { standard, recovery, operations };
}
