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

export const organizationRoleSchema = z.enum(['OWNER', 'ADMIN', 'WORKSHOP_MANAGER', 'STAFF']);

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

export const organizationListResponseSchema = z.object({
  organizations: z.array(
    organizationSchema.extend({
      joinedAt: z.string().datetime().optional(),
    }),
  ),
});

export type OrganizationListResponse = z.infer<typeof organizationListResponseSchema>;

export type CreateOrganizationRequest = z.infer<typeof createOrganizationRequestSchema>;
export type UpdateOrganizationRequest = z.infer<typeof updateOrganizationRequestSchema>;
export type CreateOrganizationInvitationRequest = z.infer<
  typeof createOrganizationInvitationRequestSchema
>;
export type AcceptOrganizationInvitationRequest = z.infer<
  typeof acceptOrganizationInvitationRequestSchema
>;

export const workshopStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const workshopVisibilitySchema = z.enum(['PUBLIC', 'UNLISTED']);
export const sessionStatusSchema = z.enum(['SCHEDULED', 'CANCELLED', 'COMPLETED']);

export const categorySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100),
  description: z.string().nullable(),
});
export const workshopSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  categoryId: z.string().uuid().nullable(),
  slug: z.string().min(2).max(100),
  title: z.string().min(3).max(180),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  status: workshopStatusSchema,
  visibility: workshopVisibilitySchema,
  publishedAt: z.string().datetime().nullable(),
});
const workshopRequestFields = z.object({
  title: z.string().trim().min(3).max(180),
  slug: z.string().trim().min(2).max(100).optional(),
  summary: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().max(20000).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  categoryName: z.string().trim().min(1).max(100).optional(),
  visibility: workshopVisibilitySchema.optional(),
});
export const createWorkshopRequestSchema = workshopRequestFields.refine(
  (value) => !(value.categoryId && value.categoryName),
  {
    message: 'Choose an existing category or enter a new one, not both.',
    path: ['categoryName'],
  },
);
export const updateWorkshopRequestSchema = workshopRequestFields
  .partial()
  .refine((value) => !(value.categoryId && value.categoryName), {
    message: 'Choose an existing category or enter a new one, not both.',
    path: ['categoryName'],
  })
  .refine((value) => Object.keys(value).length > 0);

export const venueSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  name: z.string().min(2).max(160),
  address: z.string().nullable(),
  timezone: z.string().nullable(),
  isActive: z.boolean(),
});
export const createVenueRequestSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().max(500).nullable().optional(),
  timezone: z.string().trim().max(64).nullable().optional(),
});
export const updateVenueRequestSchema = createVenueRequestSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0);

export const createSessionRequestSchema = z.object({
  workshopId: z.string().uuid(),
  venueId: z.string().uuid().nullable().optional(),
  title: z.string().trim().max(180).nullable().optional(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  bookingOpensAt: z.string().datetime({ offset: true }).nullable().optional(),
  bookingClosesAt: z.string().datetime({ offset: true }).nullable().optional(),
  capacity: z.number().int().positive().max(100000),
});
export const updateSessionRequestSchema = createSessionRequestSchema
  .omit({ workshopId: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0);

export type WorkshopStatus = z.infer<typeof workshopStatusSchema>;
export type WorkshopVisibility = z.infer<typeof workshopVisibilitySchema>;
export type SessionStatus = z.infer<typeof sessionStatusSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Workshop = z.infer<typeof workshopSchema>;
export type CreateWorkshopRequest = z.infer<typeof createWorkshopRequestSchema>;
export type UpdateWorkshopRequest = z.infer<typeof updateWorkshopRequestSchema>;
export type Venue = z.infer<typeof venueSchema>;
export type CreateVenueRequest = z.infer<typeof createVenueRequestSchema>;
export type UpdateVenueRequest = z.infer<typeof updateVenueRequestSchema>;
export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;
export type UpdateSessionRequest = z.infer<typeof updateSessionRequestSchema>;

export const publicWorkshopQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  page: z.number().int().positive().max(1_000_000).default(1),
  pageSize: z.number().int().positive().max(48).default(12),
});

export const publicSessionSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string().nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  capacity: z.number().int().positive(),
  reservedCount: z.number().int().nonnegative(),
  bookingOpensAt: z.string().datetime().nullable(),
  bookingClosesAt: z.string().datetime().nullable(),
  venue: z
    .object({
      name: z.string(),
      address: z.string().nullable(),
      timezone: z.string().nullable(),
    })
    .nullable(),
});

export const publicWorkshopCardSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  publishedAt: z.string().datetime().nullable(),
  organization: z.object({ name: z.string(), slug: z.string() }),
  category: z.object({ name: z.string(), slug: z.string() }).nullable(),
  upcomingSessions: z.array(publicSessionSummarySchema),
});

export const publicWorkshopListResponseSchema = z.object({
  workshops: z.array(publicWorkshopCardSchema),
  pagination: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }),
});

export const publicWorkshopDetailResponseSchema = z.object({
  workshop: publicWorkshopCardSchema.extend({
    description: z.string().nullable(),
  }),
});

export type PublicWorkshopQuery = z.infer<typeof publicWorkshopQuerySchema>;
export type PublicWorkshopCard = z.infer<typeof publicWorkshopCardSchema>;
export type PublicWorkshopListResponse = z.infer<typeof publicWorkshopListResponseSchema>;
export type PublicWorkshopDetailResponse = z.infer<typeof publicWorkshopDetailResponseSchema>;

export const publicWorkshopCategoriesResponseSchema = z.object({
  categories: z.array(
    z.object({
      name: z.string().min(1).max(100),
      slug: z.string().min(1).max(100),
    }),
  ),
});
export type PublicWorkshopCategoriesResponse = z.infer<
  typeof publicWorkshopCategoriesResponseSchema
>;

export const reservationStatusSchema = z.enum([
  'CONFIRMED',
  'CANCELLED',
  'ATTENDED',
  'NO_SHOW',
  'EXPIRED',
]);

export const customerReservationQuerySchema = z.object({
  page: z.number().int().positive().max(1_000_000).default(1),
  pageSize: z.number().int().positive().max(48).default(12),
  status: reservationStatusSchema.optional(),
});

export const customerReservationSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  quantity: z.number().int().positive(),
  status: reservationStatusSchema,
  cancelledAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  session: z.object({
    id: z.string().uuid(),
    title: z.string().nullable(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    status: sessionStatusSchema,
  }),
  workshop: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    title: z.string(),
  }),
  organization: z.object({
    name: z.string(),
    slug: z.string(),
  }),
  venue: z
    .object({
      name: z.string(),
      address: z.string().nullable(),
      timezone: z.string().nullable(),
    })
    .nullable(),
});

export const customerReservationListResponseSchema = z.object({
  reservations: z.array(customerReservationSchema),
  pagination: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }),
});

export type ReservationStatus = z.infer<typeof reservationStatusSchema>;
export type CustomerReservation = z.infer<typeof customerReservationSchema>;
export type CustomerReservationQuery = z.infer<typeof customerReservationQuerySchema>;
export type CustomerReservationListResponse = z.infer<typeof customerReservationListResponseSchema>;

export const createCustomerReservationRequestSchema = z.object({
  sessionId: z.string().uuid(),
  quantity: z.number().int().min(1).max(8),
});

export const customerReservationCreateResponseSchema = z.object({
  reservation: z.object({
    id: z.string().uuid(),
    reference: z.string().min(1).max(24),
    quantity: z.number().int().positive().max(8),
    status: z.literal('CONFIRMED'),
    createdAt: z.string().datetime(),
    session: z.object({
      id: z.string().uuid(),
      title: z.string().nullable(),
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime(),
      workshop: z.object({
        id: z.string().uuid(),
        slug: z.string(),
        title: z.string(),
      }),
      organization: z.object({
        name: z.string(),
        slug: z.string(),
      }),
      venue: z
        .object({
          name: z.string(),
          address: z.string().nullable(),
          timezone: z.string().nullable(),
        })
        .nullable(),
    }),
  }),
});

export const customerReservationCancelResponseSchema = z.object({
  reservation: z.object({
    id: z.string().uuid(),
    reference: z.string(),
    quantity: z.number().int().positive(),
    status: z.literal('CANCELLED'),
    cancelledAt: z.string().datetime().nullable(),
    updatedAt: z.string().datetime(),
  }),
});

export type CreateCustomerReservationRequest = z.infer<
  typeof createCustomerReservationRequestSchema
>;
export type CustomerReservationCreateResponse = z.infer<
  typeof customerReservationCreateResponseSchema
>;
export type CustomerReservationCancelResponse = z.infer<
  typeof customerReservationCancelResponseSchema
>;

export const organizationWorkspaceReservationSchema = z.object({
  id: z.string().uuid(),
  reference: z.string().min(1).max(24),
  quantity: z.number().int().positive(),
  status: z.enum(['CONFIRMED', 'CANCELLED', 'ATTENDED', 'NO_SHOW', 'EXPIRED']),
  createdAt: z.string().datetime(),
  cancelledAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
  user: z.object({
    id: z.string().uuid(),
    displayName: z.string(),
    email: z.string().email(),
  }),
  session: z.object({
    id: z.string().uuid(),
    title: z.string().nullable(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    status: z.enum(['SCHEDULED', 'CANCELLED', 'COMPLETED']),
    workshop: z.object({
      id: z.string().uuid(),
      title: z.string(),
      slug: z.string(),
    }),
    venue: z.object({ name: z.string(), timezone: z.string().nullable() }).nullable(),
  }),
});

export const organizationWorkspaceReservationListResponseSchema = z.object({
  reservations: z.array(organizationWorkspaceReservationSchema),
  pagination: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive().max(100),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }),
});

export const organizationWorkspaceDashboardResponseSchema = z.object({
  generatedAt: z.string().datetime(),
  summary: z.object({
    workshops: z.object({
      total: z.number().int().nonnegative(),
      DRAFT: z.number().int().nonnegative(),
      PUBLISHED: z.number().int().nonnegative(),
      ARCHIVED: z.number().int().nonnegative(),
    }),
    sessions: z.object({
      total: z.number().int().nonnegative(),
      SCHEDULED: z.number().int().nonnegative(),
      CANCELLED: z.number().int().nonnegative(),
      COMPLETED: z.number().int().nonnegative(),
      upcoming: z.number().int().nonnegative(),
    }),
    reservations: z.object({
      total: z.number().int().nonnegative(),
      CONFIRMED: z.number().int().nonnegative(),
      CANCELLED: z.number().int().nonnegative(),
      ATTENDED: z.number().int().nonnegative(),
      NO_SHOW: z.number().int().nonnegative(),
      EXPIRED: z.number().int().nonnegative(),
    }),
    capacity: z.object({
      upcomingTotal: z.number().int().nonnegative(),
      upcomingReserved: z.number().int().nonnegative(),
      upcomingRemaining: z.number().int().nonnegative(),
    }),
  }),
  upcomingSessions: z.array(
    z.object({
      id: z.string().uuid(),
      title: z.string().nullable(),
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime(),
      capacity: z.number().int().positive(),
      reservedCount: z.number().int().nonnegative(),
      workshop: z.object({ id: z.string().uuid(), title: z.string(), slug: z.string() }),
      venue: z.object({ name: z.string(), timezone: z.string().nullable() }).nullable(),
    }),
  ),
});

export type OrganizationWorkspaceReservation = z.infer<
  typeof organizationWorkspaceReservationSchema
>;
export type OrganizationWorkspaceReservationListResponse = z.infer<
  typeof organizationWorkspaceReservationListResponseSchema
>;
export type OrganizationWorkspaceDashboardResponse = z.infer<
  typeof organizationWorkspaceDashboardResponseSchema
>;

export const organizationCategoryListResponseSchema = z.object({
  categories: z.array(categorySchema),
});

export const organizationWorkshopListResponseSchema = z.object({
  workshops: z.array(
    workshopSchema.extend({
      category: z
        .object({
          id: z.string().uuid(),
          name: z.string(),
          slug: z.string(),
        })
        .nullable(),
      _count: z.object({ sessions: z.number().int().nonnegative() }),
    }),
  ),
});

export const organizationSessionSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  workshopId: z.string().uuid(),
  venueId: z.string().uuid().nullable(),
  title: z.string().nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  bookingOpensAt: z.string().datetime().nullable(),
  bookingClosesAt: z.string().datetime().nullable(),
  capacity: z.number().int().positive(),
  reservedCount: z.number().int().nonnegative(),
  status: sessionStatusSchema,
  workshop: z.object({
    id: z.string().uuid(),
    title: z.string(),
    slug: z.string(),
    status: workshopStatusSchema,
  }),
  venue: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      timezone: z.string().nullable(),
    })
    .nullable(),
});

export const organizationSessionListResponseSchema = z.object({
  sessions: z.array(organizationSessionSchema),
});

export const organizationVenueListResponseSchema = z.object({
  venues: z.array(venueSchema),
});

export const organizationMemberSchema = z.object({
  id: z.string().uuid(),
  role: organizationRoleSchema,
  status: z.string(),
  createdAt: z.string().datetime(),
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email(),
    displayName: z.string(),
  }),
});

export const organizationMemberListResponseSchema = z.object({
  members: z.array(organizationMemberSchema),
});

export const organizationInvitationSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['ADMIN', 'WORKSHOP_MANAGER', 'STAFF']),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED']),
  expiresAt: z.string().datetime(),
  acceptedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  invitedBy: z.object({
    id: z.string().uuid(),
    displayName: z.string(),
    email: z.string().email(),
  }),
});

export const organizationInvitationListResponseSchema = z.object({
  invitations: z.array(organizationInvitationSchema),
});

export const pendingOrganizationInvitationSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['ADMIN', 'WORKSHOP_MANAGER', 'STAFF']),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  organization: z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
  }),
  invitedBy: z.object({ displayName: z.string() }),
});

export const pendingOrganizationInvitationListResponseSchema = z.object({
  invitations: z.array(pendingOrganizationInvitationSchema),
});

export const respondToOrganizationInvitationRequestSchema = z.object({
  decision: z.enum(['ACCEPT', 'DECLINE']),
});

export type PendingOrganizationInvitation = z.infer<typeof pendingOrganizationInvitationSchema>;
export type PendingOrganizationInvitationListResponse = z.infer<
  typeof pendingOrganizationInvitationListResponseSchema
>;
export type RespondToOrganizationInvitationRequest = z.infer<
  typeof respondToOrganizationInvitationRequestSchema
>;

export type OrganizationWorkshopListResponse = z.infer<
  typeof organizationWorkshopListResponseSchema
>;
export type OrganizationSession = z.infer<typeof organizationSessionSchema>;
export type OrganizationSessionListResponse = z.infer<typeof organizationSessionListResponseSchema>;
export type OrganizationVenueListResponse = z.infer<typeof organizationVenueListResponseSchema>;
export type OrganizationMember = z.infer<typeof organizationMemberSchema>;
export type OrganizationMemberListResponse = z.infer<typeof organizationMemberListResponseSchema>;
export type OrganizationInvitation = z.infer<typeof organizationInvitationSchema>;
export type OrganizationInvitationListResponse = z.infer<
  typeof organizationInvitationListResponseSchema
>;

export const platformAdminOrganizationStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']);
export const platformAdminUserStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);
export const platformAdminGrantStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);

export const platformAdminListQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
  q: z.string().trim().min(1).max(120).optional(),
  status: z.string().trim().min(1).max(32).optional(),
});

export const platformAdminReasonRequestSchema = z.object({
  reason: z.string().trim().min(10).max(500),
});

export const platformAdminOrganizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  status: platformAdminOrganizationStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  membershipsCount: z.number().int().nonnegative(),
  workshopsCount: z.number().int().nonnegative(),
  venuesCount: z.number().int().nonnegative(),
});

export const platformAdminUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string(),
  status: platformAdminUserStatusSchema,
  emailVerifiedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  platformAdminStatus: platformAdminGrantStatusSchema.nullable(),
  membershipsCount: z.number().int().nonnegative(),
  reservationsCount: z.number().int().nonnegative(),
});

export const platformAdminPaginationSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export const platformAdminOrganizationListResponseSchema = z.object({
  organizations: z.array(platformAdminOrganizationSchema),
  pagination: platformAdminPaginationSchema,
});

export const platformAdminUserListResponseSchema = z.object({
  users: z.array(platformAdminUserSchema),
  pagination: platformAdminPaginationSchema,
});

export const platformAdminMetricsResponseSchema = z.object({
  organizations: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
    archived: z.number().int().nonnegative(),
  }),
  users: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
  }),
  platformAdmins: z.number().int().nonnegative(),
  workshops: z.number().int().nonnegative(),
  reservations: z.number().int().nonnegative(),
});

export type PlatformAdminListQuery = z.infer<typeof platformAdminListQuerySchema>;
export type PlatformAdminReasonRequest = z.infer<typeof platformAdminReasonRequestSchema>;
export type PlatformAdminOrganization = z.infer<typeof platformAdminOrganizationSchema>;
export type PlatformAdminUser = z.infer<typeof platformAdminUserSchema>;
export type PlatformAdminMetricsResponse = z.infer<typeof platformAdminMetricsResponseSchema>;
