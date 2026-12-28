import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().url(),
    AUTH_TOKEN_ENCRYPTION_KEY: z.string().refine(
      (value) => {
        const decoded = Buffer.from(value, 'base64');
        return decoded.length === 32 && decoded.toString('base64') === value;
      },
      { message: 'AUTH_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.' },
    ),
    APP_BASE_URL: z
      .string()
      .url()
      .default('http://localhost:3000')
      .refine((value) => new URL(value).origin === value, {
        message: 'APP_BASE_URL must be an origin without a path or trailing slash.',
      }),
    EMAIL_PROVIDER: z.enum(['console', 'resend']).default('console'),
    EMAIL_API_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(1).optional(),
    ),
    EMAIL_FROM: z.string().min(3).default('WorkshopOS <notifications@example.test>'),
    WORKER_INSTANCE_ID: z.string().trim().min(1).max(160).optional(),
    WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(250).max(60_000).default(2_000),
    WORKER_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(20),
    WORKER_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(8),
  })
  .superRefine((value, context) => {
    if (value.EMAIL_PROVIDER === 'resend' && !value.EMAIL_API_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_API_KEY'],
        message: 'EMAIL_API_KEY is required when EMAIL_PROVIDER=resend.',
      });
    }
    if (value.NODE_ENV === 'production' && value.EMAIL_PROVIDER !== 'resend') {
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_PROVIDER'],
        message: 'Production must use the Resend email provider.',
      });
    }
    if (value.NODE_ENV === 'production' && new URL(value.APP_BASE_URL).protocol !== 'https:') {
      context.addIssue({
        code: 'custom',
        path: ['APP_BASE_URL'],
        message: 'Production APP_BASE_URL must use HTTPS.',
      });
    }
    if (value.NODE_ENV === 'production' && !process.env.EMAIL_FROM) {
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_FROM'],
        message: 'EMAIL_FROM must be explicitly configured in production.',
      });
    }
  });

export const env = envSchema.parse(process.env);
