# Delivery Roadmap

Deliver small reviewable increments on feature branches. The developer pulls and tests locally before merge; main remains releasable.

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

M1 implementation is in place; local verification is pending.

## M2 — API foundation

- [ ] Express composition and server lifecycle.
- [ ] Request IDs, structured logging, security headers, CORS, centralized errors.
- [ ] Health/readiness endpoints.
- [ ] OpenAPI baseline and integration-test harness.

## M3 — Data model

- [ ] Prisma schema and initial migration.
- [ ] Tenant-aware relationships, constraints, indexes, and seed strategy.
- [ ] Migration-from-empty-database verification.

## M4 — Authentication

- [ ] Registration, login, logout, refresh rotation, current-user endpoint.
- [ ] Password recovery and abuse protections.
- [ ] Session revocation and integration tests.

## M5 — Organizations and access control

- [ ] Organization creation/profile.
- [ ] Memberships, roles, invitations, authorization policies.
- [ ] Tenant-isolation tests.

## M6 — Workshop operations

- [ ] Categories, workshops, venues, sessions.
- [ ] Draft/publish/archive lifecycle and scheduling rules.
- [ ] Organization operational APIs.

## M7 — Public and customer experience

- [ ] Discovery, filters, pagination, workshop detail.
- [ ] Customer account and reservation history.
- [ ] Responsive accessible loading/error/empty states.

## M8 — Reservation engine

- [ ] Atomic capacity allocation and cancellation.
- [ ] Idempotency and active-reservation uniqueness.
- [ ] PostgreSQL concurrency tests and oversell prevention.

## M9 — Organization workspace

- [ ] Dashboard, workshop/session management, participant list, reservation operations.
- [ ] Role-aware navigation and actions.

## M10 — Background processing

- [ ] Transactional outbox dispatcher and BullMQ worker.
- [ ] Invitation delivery, retry/dead-letter handling.
- [ ] Notification foundations.

## M11 — Platform administration

- [ ] Organization/user lookup, activation/suspension, basic metrics.
- [ ] Separate platform-admin authorization and audit coverage.

## M12 — Release hardening

- [ ] Playwright critical paths, security review, dependency audit, observability.
- [ ] Deployment runbook, production environment, migration procedure.

## Merge gates

Before merge: format check, lint, typecheck, unit tests, relevant integration tests, production builds, migration validation, and manual browser verification where applicable. Never claim a check passed unless it was run and inspected.
