# Database Design

PostgreSQL is the source of truth for application state. Prisma ORM 7 provides typed access and migration management; PostgreSQL constraints remain authoritative for integrity and concurrency.

## Modeling principles

- UUID primary keys; UTC `timestamptz` instants; IANA timezone identifiers on organizations and optionally venues.
- A single global customer identity. Organization access is represented by memberships, not separate organization-specific user accounts.
- Organization-owned records carry `organization_id` where it materially improves scoping and integrity.
- Composite foreign keys bind sessions to workshops and venues within the same organization, and reservations to sessions within the same organization.
- Deactivation and archival preserve historical reservation and audit references. Core business records use restrictive deletes.
- Secrets are stored only as hashes: password hashes, refresh-token hashes, reset-token hashes, and invitation-token hashes.

## Core schema

Users, platform-admin grants, organizations, memberships, invitations, categories, workshops, venues, sessions, reservations, refresh sessions, password-reset tokens, idempotency records, audit logs, and outbox events are included in the initial schema. Platform-admin grants are separate from organization memberships, so platform privileges never imply tenant membership. Check-in and waitlist tables remain later-release work.

## Reservation invariants

- `sessions.capacity > 0`.
- `0 <= sessions.reserved_count <= sessions.capacity`.
- Reservation quantity must be positive.
- At most one `CONFIRMED` reservation per user/session, enforced with a PostgreSQL partial unique index.
- The counter and reservation row must be changed in one transaction. Allocation must use a conditional update such as:
  `UPDATE sessions SET reserved_count = reserved_count + $quantity WHERE id = $sessionId AND status = 'SCHEDULED' AND reserved_count + $quantity <= capacity RETURNING id`.
- Cancellation must conditionally transition a confirmed reservation and decrement the session counter in the same transaction. Only the transaction that changes the status may decrement.
- A unique idempotency record scoped by user, operation, and key prevents duplicate mutation requests. The same key with a different request hash is a conflict.
- Availability reads are advisory. PostgreSQL is authoritative.

## Tenant integrity

Tenant context is derived from authenticated identity and verified membership. It is never trusted from a request body or query parameter. Repository methods must require organization context and scope every read/write.

A composite foreign key binds each session to a workshop in the same organization, and another binds each reservation to a session in the same organization. PostgreSQL triggers validate that a session's optional venue belongs to the same organization and prevent a linked venue from being moved across organizations. These database constraints complement, but do not replace, authorization checks.

## Operational tables

- `refresh_sessions`: token rotation, revocation, expiry, and reuse detection support.
- `password_reset_tokens`: one-time, expiring hashed reset tokens.
- `idempotency_records`: mutation replay protection with request hash and response.
- `audit_logs`: append-oriented record of sensitive actions.
- `outbox_events`: durable event publication intent committed with business changes.

The outbox dispatcher and reservation service are implemented in later milestones. The initial migration creates their durable storage and indexes only.

## Migration policy

- Commit every migration; never edit a migration after it has been applied or shared.
- Use `prisma migrate dev` only against local development databases.
- Use `prisma migrate deploy` in test/staging/production deployment pipelines.
- Do not use `prisma db push` as the normal schema-evolution workflow.
- Review generated SQL for destructive changes. Preserve existing data; no automatic reset of a shared database.
