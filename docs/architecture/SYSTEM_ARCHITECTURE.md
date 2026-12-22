# System Architecture

## Style

A modular monolith in one pnpm workspace. Web, API, and worker are separately runnable processes sharing a domain codebase and PostgreSQL. Microservices are out of scope until operational pressure justifies them.

## Runtime components

| Component              | Responsibility                                                                  |
| ---------------------- | ------------------------------------------------------------------------------- |
| Web (Next.js)          | Public directory and customer, organization, platform-admin experiences         |
| API (Express 5)        | Authentication, authorization, validation, use cases, persistence, REST/OpenAPI |
| Worker                 | Outbox dispatch, invitation delivery, notifications, scheduled work             |
| PostgreSQL             | Durable state and transactional invariants                                      |
| Redis                  | Rate-limit state and BullMQ transport                                           |
| Object storage (later) | Workshop and organization media                                                 |

The browser and Next.js server call the Express API. Next.js never connects directly to PostgreSQL or implements a second copy of business rules. The API owns data access and authorization.

## Workspace boundaries

- apps/web: Next.js App Router application.
- apps/api: Express server, domain modules, Prisma schema and migrations.
- apps/worker: background job entry point and processors.
- packages/contracts: shared transport schemas/contracts; no persistence or application-runtime imports.

Backend modules own routes, controllers, schemas, services, repositories, policies, and tests. Controllers translate HTTP; services coordinate use cases; repositories own queries; policies express authorization and domain rules. Cross-module dependencies are explicit; avoid circular imports.

## Initial backend modules

Auth, users, organizations, memberships, invitations, categories, workshops, venues, sessions, reservations, audit, outbox, and platform administration.

## Request flow

1. Request receives a correlation ID.
2. Authentication resolves principal and session state.
3. Zod validates untrusted input.
4. Authorization checks platform role or active organization membership and resource permissions.
5. Controller calls application/domain service.
6. Service applies rules and coordinates repository operations.
7. Repository uses Prisma/PostgreSQL with tenant scope and database constraints.
8. Response maps to a stable contract; errors are handled centrally.

## Transactions and async

Transactions contain database work only and remain short. Never call email or external APIs inside a transaction. When asynchronous work is required, write an outbox event in the same transaction as the business change. A dispatcher publishes it to BullMQ; workers are idempotent with bounded retries/backoff. Assume at-least-once delivery.

## Frontend and operations

Use Server Components for server-rendered pages and initial public data; Client Components only for interaction/browser APIs. Authenticated interactive data may use TanStack Query. Share design tokens, but keep distinct navigation for the four experiences. UI visibility is never authorization.

Validate environment at startup; expose liveness/readiness; use structured logs with request IDs and secret redaction; use stable error codes; run versioned migrations as an explicit deployment step.
