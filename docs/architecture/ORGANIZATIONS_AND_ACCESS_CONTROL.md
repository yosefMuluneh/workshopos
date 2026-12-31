# Organizations and Access Control

M4 implements the organization boundary on top of the identity and organization tables introduced in M2. A user keeps one global account and may hold a different role in each organization.

## Organization lifecycle

- Any authenticated user may create an organization.
- Creation and the creator's active OWNER membership are committed in one PostgreSQL transaction.
- Slugs are normalized to lowercase kebab-case and must be unique.
- Organization profile updates are OWNER-only.
- Organization lists are derived from the caller's active memberships.
- Suspended or archived organizations are not available through member workspace endpoints.

## Roles and current M4 permissions

| Capability                           | Owner | Admin | Workshop Manager | Staff |
| ------------------------------------ | ----- | ----- | ---------------- | ----- |
| Read organization profile            | Yes   | Yes   | Yes              | Yes   |
| Update organization profile          | Yes   | No    | No               | No    |
| Read member directory                | Yes   | No    | No               | No    |
| Change member roles / remove members | Yes   | No    | No               | No    |
| Create, list, revoke invitations     | Yes   | No    | No               | No    |
| Read reservations and participants   | Yes   | Yes   | Yes              | Yes   |
| Cancel confirmed reservations        | Yes   | Yes   | Yes              | No    |
| Mark attendance                      | Yes   | Yes   | Yes              | Yes   |

M5 adds workshop, venue, and session permissions for Admin and Workshop Manager. M8 adds participant visibility and attendance operations for Staff while keeping reservation cancellation restricted to Owner, Admin, and Workshop Manager.

Ownership is protected: M4 does not allow an owner to be demoted or removed through ordinary member-management endpoints. The database's partial unique index also prevents more than one active owner per organization.

## Invitations

- Only an organization owner can create or revoke an invitation.
- OWNER invitations are not supported; ownership transfer requires a separately designed, audited flow.
- Invitation roles are ADMIN, WORKSHOP_MANAGER, and STAFF.
- Tokens are high-entropy opaque values. Only a SHA-256 hash is stored.
- Invitations expire after seven days and can be accepted only by an authenticated account whose email matches the invitation.
- Acceptance, membership activation/creation, invitation consumption, and audit logging occur in one transaction.
- The create-invitation response returns the raw token once so the owner can hand it to the invitee during this milestone. Email delivery is intentionally deferred to M9's outbox worker.

## API

All endpoints below require an Authorization Bearer access token.

| Method | Path                                                                                   | Purpose                                             |
| ------ | -------------------------------------------------------------------------------------- | --------------------------------------------------- |
| POST   | /api/v1/organizations                                                                  | Create an organization and become its owner         |
| GET    | /api/v1/organizations                                                                  | List the caller's active organizations              |
| GET    | /api/v1/organizations/:organizationId                                                  | Read an organization profile                        |
| PATCH  | /api/v1/organizations/:organizationId                                                  | Update an organization profile (owner)              |
| GET    | /api/v1/organizations/:organizationId/members                                          | List active members (owner)                         |
| PATCH  | /api/v1/organizations/:organizationId/members/:membershipId                            | Change a member role (owner)                        |
| DELETE | /api/v1/organizations/:organizationId/members/:membershipId                            | Suspend a membership (owner)                        |
| GET    | /api/v1/organizations/:organizationId/invitations                                      | List invitations (owner)                            |
| POST   | /api/v1/organizations/:organizationId/invitations                                      | Create an invitation (owner)                        |
| GET    | /api/v1/organizations/:organizationId/workspace/dashboard                              | Read persisted organization metrics                 |
| GET    | /api/v1/organizations/:organizationId/workspace/reservations                           | Read organization reservations and participants     |
| POST   | /api/v1/organizations/:organizationId/workspace/reservations/:reservationId/cancel     | Cancel a confirmed reservation (manager roles)      |
| PATCH  | /api/v1/organizations/:organizationId/workspace/reservations/:reservationId/attendance | Mark attendance (all active roles)                  |
| DELETE | /api/v1/organizations/:organizationId/invitations/:invitationId                        | Revoke a pending invitation (owner)                 |
| POST   | /api/v1/organizations/invitations/accept                                               | Accept an invitation as the matching signed-in user |

## Tenant isolation

The organization ID in a URL is only a resource selector, never proof of access. Every organization-scoped service operation first resolves an active membership for the authenticated user and an active organization. Missing membership is returned as 404 to avoid disclosing another tenant's existence; insufficient permissions return 403. Member, invitation, and audit queries include the organization ID in their predicates.

Organization creation, profile changes, role changes, member removal, invitation creation/revocation, and invitation acceptance write audit events. Invitation tokens and other secrets are never written to audit metadata.

## Verification

The integration suite covers organization creation and owner assignment, non-member isolation, invitation acceptance, role boundaries, and user-scoped organization listing. Run the API integration tests against the configured PostgreSQL test database before merging. M4 does not add a database migration because the organization, membership, invitation, and active-owner constraints were established in M2.
