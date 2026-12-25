import { z } from 'zod';

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export const paginationSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().positive().max(100),
  total: z.number().int().nonnegative(),
});

export type Pagination = z.infer<typeof paginationSchema>;

export const authEmailSchema = z
  .string()
  .trim()
  .email()
  .max(320)
  .transform((value) => value.toLowerCase());

export const authRegisterRequestSchema = z.object({
  email: authEmailSchema,
  password: z.string().min(12).max(128),
  displayName: z.string().trim().min(2).max(120),
});

export const authLoginRequestSchema = z.object({
  email: authEmailSchema,
  password: z.string().min(1).max(128),
});

export const authForgotPasswordRequestSchema = z.object({
  email: authEmailSchema,
});

export const authResetPasswordRequestSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(12).max(128),
});

export const publicUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string(),
});

export const authSessionResponseSchema = z.object({
  user: publicUserSchema,
  accessToken: z.string().min(1),
  csrfToken: z.string().min(32),
});

export const currentUserResponseSchema = z.object({
  user: publicUserSchema,
});

export const authMessageResponseSchema = z.object({
  message: z.string().min(1),
});

export const sessionSummarySchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string(),
  expiresAt: z.string(),
  current: z.boolean(),
});

export const sessionListResponseSchema = z.object({
  sessions: z.array(sessionSummarySchema),
});

export type AuthRegisterRequest = z.infer<typeof authRegisterRequestSchema>;
export type AuthLoginRequest = z.infer<typeof authLoginRequestSchema>;
export type AuthForgotPasswordRequest = z.infer<typeof authForgotPasswordRequestSchema>;
export type AuthResetPasswordRequest = z.infer<typeof authResetPasswordRequestSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;
export type CurrentUserResponse = z.infer<typeof currentUserResponseSchema>;
export type AuthMessageResponse = z.infer<typeof authMessageResponseSchema>;
export type SessionSummary = z.infer<typeof sessionSummarySchema>;
export type SessionListResponse = z.infer<typeof sessionListResponseSchema>;


export const organizationRoleSchema = z.enum([
  'OWNER',
  'ADMIN',
  'WORKSHOP_MANAGER',
  'STAFF',
]);

export const organizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(80),
  description: z.string().nullable(),
  timezone: z.string().min(1).max(64),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']),
  role: organizationRoleSchema.optional(),
});

export const createOrganizationRequestSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});

export const updateOrganizationRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

export const createOrganizationInvitationRequestSchema = z.object({
  email: authEmailSchema,
  role: z.enum(['ADMIN', 'WORKSHOP_MANAGER', 'STAFF']),
});

export const acceptOrganizationInvitationRequestSchema = z.object({
  token: z.string().min(32).max(256),
});

export type OrganizationRole = z.infer<typeof organizationRoleSchema>;
export type Organization = z.infer<typeof organizationSchema>;
export type CreateOrganizationRequest = z.infer<typeof createOrganizationRequestSchema>;
export type UpdateOrganizationRequest = z.infer<typeof updateOrganizationRequestSchema>;
export type CreateOrganizationInvitationRequest = z.infer<
  typeof createOrganizationInvitationRequestSchema
>;
export type AcceptOrganizationInvitationRequest = z.infer<
  typeof acceptOrganizationInvitationRequestSchema
>;
