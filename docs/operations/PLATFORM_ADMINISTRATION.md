# Platform administration

Platform administration is a separate authorization domain. An organization owner, admin, or staff member does not gain platform privileges from organization membership. Every `/api/v1/platform/*` request requires an authenticated, active user and a separate active `PlatformAdminGrant`.

## Provisioning the first platform administrator

There is deliberately no HTTP endpoint that can grant platform administrator access. Provision grants through a controlled operator session with database access:

1. Register the intended operator account and verify that it is active.
2. Configure the same API environment used by the application, including `DATABASE_URL` and the auth settings.
3. Run:

```bash
pnpm --filter @workshopos/api platform-admin:grant -- operator@example.com
```

A previously suspended grant is not silently reactivated. After an explicit security review, use:

```bash
pnpm --filter @workshopos/api platform-admin:grant -- operator@example.com --reactivate
```

Revoke a grant without suspending the user's normal account:

```bash
pnpm --filter @workshopos/api platform-admin:grant -- operator@example.com --revoke
```

Revocation is serialized with user suspension and grant provisioning, is audited, and is refused when it would remove the last active platform administrator.

The command records a global audit entry. Keep database credentials and production shell access restricted; do not expose this command through an application route or customer-facing interface.

## API surface

All endpoints below require the active platform grant:

| Method | Path                                                      | Purpose                                         |
| ------ | --------------------------------------------------------- | ----------------------------------------------- |
| GET    | `/api/v1/platform/metrics`                                | Persisted platform-wide counts                  |
| GET    | `/api/v1/platform/organizations`                          | Paginated organization search and status filter |
| GET    | `/api/v1/platform/organizations/:organizationId`          | Organization detail and aggregate counts        |
| POST   | `/api/v1/platform/organizations/:organizationId/suspend`  | Suspend an active organization                  |
| POST   | `/api/v1/platform/organizations/:organizationId/activate` | Reactivate a suspended organization             |
| GET    | `/api/v1/platform/users`                                  | Paginated user search and status filter         |
| GET    | `/api/v1/platform/users/:userId`                          | User detail and membership/reservation counts   |
| POST   | `/api/v1/platform/users/:userId/suspend`                  | Suspend a user and revoke active sessions       |
| POST   | `/api/v1/platform/users/:userId/activate`                 | Reactivate a suspended user                     |

Lifecycle mutations require a reason between 10 and 500 characters. They are audited with the actor, target, previous state, reason, and relevant session-revocation counts.

## Safety rules

- Platform access is checked independently of organization membership on every request.
- Organization suspension blocks normal organization operations while preserving records for review and later reactivation.
- Archived organizations cannot be reactivated through the standard activation endpoint.
- User suspension revokes all refresh sessions and invalidates outstanding password-reset tokens. Existing access tokens also fail because authentication checks the user's active status.
- An administrator cannot suspend their own account.
- The last active platform administrator cannot be suspended. Active grant rows are locked during this check to prevent concurrent administrators from removing each other.
- Reactivating a user does not automatically reactivate a suspended platform grant. Grant reactivation remains a controlled CLI operation.
- Platform audit events are global audit records (`organization_id = NULL`) and are not mixed into organization-scoped audit views.

## Operational checks

Platform metrics are calculated from persisted organizations, users, workshops, reservations, and active grants. They are not seeded demo counters. Use the platform list endpoints for paginated detail rather than returning unbounded tables to the browser.
