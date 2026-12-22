# Database Design Baseline

This captures integrity requirements before Prisma schema implementation. The schema and migrations become executable source of truth in the data-model milestone.

## Core entities

User, Organization, Membership, Invitation, Category, Workshop, Venue, Session, Reservation, RefreshSession, PasswordResetToken, IdempotencyRecord, AuditLog, OutboxEvent. Release 2 adds CheckIn and WaitlistEntry.

## Relationships

- User has memberships; organization has memberships, invitations, workshops, venues, audit events.
- Workshop optionally belongs to a platform category and has sessions.
- Session belongs to a workshop and venue (venue may be optional for online sessions).
- Session has reservations; reservation belongs to one customer and one session.

## Tenant integrity

- Every organization-owned row carries organization scope directly or through a relationship verified in the same query.
- Tenant repository methods require organization context and scope every query.
- Nested IDs are checked for ownership; never trust client-supplied organization IDs.
- Unique membership on userId + organizationId.
- Unique workshop slug on organizationId + slug.
- Composite foreign keys or equivalent constraints prevent cross-organization workshop/venue/session relationships where practical.
- Tenant-isolation integration tests are mandatory.

## Reservation integrity

- Maintain reservedCount on each session as the allocation counter.
- Increment conditionally only when session is scheduled, before deadline/start, and requested quantity fits capacity.
- Create reservation in the same transaction; failures roll back both writes.
- Cancellation conditionally transitions CONFIRMED to CANCELLED and decrements capacity in the same transaction. Only the successful transition decrements.
- Database uniqueness enforces one active reservation per user/session. Prefer a partial unique index on confirmed reservations; use SQL migration if Prisma cannot express it.
- Idempotency keys are scoped to user and operation. Same key/same body returns original result; same key/different body is rejected.
- Availability reads are advisory; PostgreSQL is authoritative.

## Constraints and indexes

Unique membership, organization-scoped workshop slug, partial active-reservation uniqueness, unique check-in per reservation (Release 2), session indexes by workshop/status/start time, reservation indexes by customer/time and session/status, audit index by organization/time, foreign keys, and positive capacity/quantity/counter checks.

Store UTC instants and an IANA timezone per organization. Preserve history; archive/suspend instead of deleting entities referenced by reservations or audit records.
