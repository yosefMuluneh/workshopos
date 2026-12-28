# Delivery Roadmap

Deliver substantial, reviewable milestones on feature branches. The developer pulls and verifies locally before merge; main remains releasable.

## M0 — Repository foundation

- [x] Confirm product model and architecture baseline.
- [x] Establish monorepo conventions and engineering documentation.
- [x] Validate local toolchain and install dependencies.
- [ ] Add initial CI checks.

## M1 — Local infrastructure and packages

- [x] Docker Compose for PostgreSQL and Redis with health checks and persistent local volumes.
- [x] API, web, worker, and contracts package scaffolds.
- [x] Environment validation and .env.example.
- [x] Root scripts for lint, typecheck, tests, and builds.
- [x] Local lint, formatting, typecheck, build, and infrastructure verification.

## M2 — Database foundation and API runtime

- [x] Select supported Prisma ORM version and PostgreSQL adapter strategy.
- [x] Define core identity, organization, workshop, session, reservation, security-token, audit, idempotency, and outbox models.
- [x] Add initial SQL migration with tenant-composite foreign keys, reservation checks, and partial active-reservation uniqueness.
- [x] Add Prisma client lifecycle and API liveness/readiness endpoints.
- [x] Add idempotent development seed and API health tests.
- [x] Local dependency installation, Prisma generation, migration, seed, and verification.

## M3 — Authentication and identity

- [x] Registration, login, logout, refresh rotation, and current-user endpoint.
- [x] Password recovery, single-use tokens, and abuse protections.
- [x] Session listing/revocation, refresh-reuse detection, and integration tests.
- [x] Local dependency installation, auth integration tests, and full verification.

## M4 — Organizations and access control

- [x] Organization creation/profile API with owner membership created transactionally.
- [x] Membership listing, role changes, removal, invitation creation/acceptance/revocation.
- [x] Server-side role authorization and tenant-scoped resource access.
- [x] Audit events for organization, membership, and invitation mutations.
- [x] Integration tests for tenant isolation, invitation acceptance, and owner-only actions.
- [x] Developer-run PostgreSQL integration tests, typecheck, lint, and production build.

## M5 — Workshop operations

- [x] Categories, workshops, venues, sessions.
- [x] Draft/publish/archive lifecycle and scheduling rules.
- [x] Organization operational APIs.
- [x] Developer-run PostgreSQL integration tests, typecheck, lint, and production build (PR #7).

## M6 — Public and customer experience

- [ ] Public discovery API: published/public workshops, text search, category filter, stable pagination, and future session summaries.
- [ ] Public workshop detail API scoped by organization slug and workshop slug.
- [ ] Customer account overview and authenticated, paginated reservation history.
- [ ] Public directory, filters, pagination, and workshop detail pages.
- [ ] Customer account and reservation history pages with clear sign-in states.
- [ ] Responsive accessible loading, error, empty, and pagination states.
- [ ] API and browser-level tests for visibility, tenant isolation, filtering, and customer ownership.

## M7 — Reservation engine

- [x] Atomic capacity allocation and cancellation, including organization-driven session cancellation.
- [x] User-scoped idempotency with request-hash mismatch protection and safe replay.
- [x] PostgreSQL concurrency tests for final-seat contention, duplicate customer reservations, and concurrent idempotency replay.
- [x] Customer-owned reservation creation/cancellation endpoints, shared contracts, and audit records.
- [x] CI verification against PostgreSQL and Redis; formatting, lint, typecheck, tests, and production build pass.

## M8 — Organization workspace

- [x] Organization-scoped reservation and participant APIs with tenant-safe pagination and filtering.
- [x] Staff attendance operations with explicit reservation/session state transitions.
- [x] Organization dashboard aggregates based on persisted data, not placeholder metrics.
- [x] Role-aware authorization for viewing participants and managing attendance.
- [x] PostgreSQL integration tests for tenant isolation, role boundaries, and state transitions; formatting, lint, typecheck, and production build pass.

## M9 — Background processing

- [x] Transactional outbox writes for reservation creation/cancellation, session cancellation, invitations, attendance, and password-reset events.
- [x] PostgreSQL outbox worker using `FOR UPDATE SKIP LOCKED`, expiring delivery leases, and crash recovery.
- [x] Bounded exponential retries, permanent-failure/dead-letter state, and provider idempotency keys.
- [x] Development console provider and production Resend adapter with secure invitation/password-reset templates.
- [x] Integration coverage for reservation/session events, encrypted invitation tokens, retry scheduling, concurrent claims, and expired-lease recovery; CI migration, lint, typecheck, tests, and build pass.

## M10 — Platform administration

- [x] Separate platform-admin grant authorization; organization membership never implies platform access.
- [x] Paginated organization and user lookup with bounded search/filter contracts.
- [x] Organization activation/suspension with reason capture and global audit trail.
- [x] User activation/suspension with refresh-session revocation, password-reset invalidation, and audit trail.
- [x] Persisted platform metrics and operational overview.
- [x] Integration tests for non-admin denial, admin authorization without organization membership, lifecycle transitions, audit records, session revocation, and concurrent administrator suspension; CI passes.

## M11 — Release hardening

- [ ] Security review of authentication, tenant boundaries, platform administration, outbox delivery, and production configuration.
- [ ] Dependency and secret/configuration audit with actionable remediation.
- [x] Weekly dependency and GitHub Actions update automation is configured through Dependabot.
- [ ] Critical-path browser end-to-end tests for customer discovery/reservation, organization operations, invitations, and platform administration.
- [x] API and worker health/readiness signals.
- [x] Structured JSON API and worker logs with query-string, recipient, message-body, token, and provider-response redaction.
- [ ] Operational metrics and alert thresholds for API latency, worker lag, and outbox delivery failures.
- [x] Production Docker/runtime configuration and deployment runbook, verified by the CI production-stack smoke test.
- [ ] Migration, backup/restore, rollback, and incident-response procedures verified through a restore/recovery exercise.
- [x] Full CI, production builds, and migration validation.
- [ ] Manual browser verification of customer and organization journeys.

## M12 — Multi-tenant frontend redesign

- [x] Product information architecture and route inventory documented for customer, organization, and platform surfaces.
- [x] Shared visual tokens and responsive public navigation foundation.
- [x] Authenticated same-origin API proxy for tenant and platform APIs.
- [x] Organization membership selector and role-aware workspace shell.
- [x] Organization dashboard backed by persisted API aggregates.
- [x] Initial organization workshop, session, venue, reservation, and team data views.
- [x] Organization settings editor backed by the organization API.
- [x] Separate platform administration shell and live metrics overview.
- [x] Searchable platform organization/user directories with reason-required lifecycle actions.
- [x] Complete create/edit/publish/archive flows for workshops and sessions.
- [x] Invitation creation, revocation, acceptance, and member role management UI.
- [x] Reservation detail, cancellation, participant search, and attendance workflows.
- [x] Customer discovery, workshop detail, account, and reservation experience redesign.
- [ ] Component tests, accessibility checks, responsive browser verification, and critical-path E2E coverage.
- [ ] Full CI and production smoke verification for the completed redesign.

## Merge gates

Before merge: format check, lint, typecheck, unit tests, relevant integration tests, production builds, migration validation, and manual browser verification where applicable. Never claim a check passed unless it was run and inspected.
