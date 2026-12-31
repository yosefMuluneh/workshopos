import { z } from 'zod';

import {
  isValidBase64EncryptionKey,
  isValidProductionAccessTokenSecret,
} from './env-validation.js';

const developmentAccessSecret = 'workshopos-local-only-access-secret-change-before-production';
const developmentEncryptionKey = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  AUTH_COOKIE_SECURE: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['true', 'false']).optional(),
  ),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  WORKER_HEARTBEAT_MAX_AGE_SECONDS: z.coerce.number().int().min(30).max(600).default(120),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  CORS_ORIGIN: z
    .string()
    .url()
    .refine((value) => new URL(value).origin === value, {
      message: 'CORS_ORIGIN must be an origin without a path or trailing slash.',
    })
    .default('http://localhost:3000'),
  AUTH_ACCESS_TOKEN_SECRET: z.string().min(32).default(developmentAccessSecret),
  AUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  AUTH_REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  AUTH_PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  AUTH_TOKEN_ENCRYPTION_KEY: z
    .string()
    .refine(isValidBase64EncryptionKey, {
      message: 'AUTH_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.',
    })
    .default(developmentEncryptionKey),
});

export const env = envSchema.parse(process.env);

if (env.NODE_ENV === 'production') {
  const missingProductionSettings = [
    process.env.CORS_ORIGIN ? null : 'CORS_ORIGIN',
    process.env.TRUST_PROXY_HOPS !== undefined ? null : 'TRUST_PROXY_HOPS',
    !isValidProductionAccessTokenSecret(env.AUTH_ACCESS_TOKEN_SECRET) ||
    env.AUTH_ACCESS_TOKEN_SECRET === developmentAccessSecret
      ? 'AUTH_ACCESS_TOKEN_SECRET'
      : null,
    env.AUTH_TOKEN_ENCRYPTION_KEY === developmentEncryptionKey ? 'AUTH_TOKEN_ENCRYPTION_KEY' : null,
  ].filter((setting): setting is string => setting !== null);

  if (missingProductionSettings.length > 0) {
    throw new Error(
      'Production requires explicit settings: ' + missingProductionSettings.join(', '),
    );
  }
}
