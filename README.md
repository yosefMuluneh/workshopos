# WorkshopOS

A multi-organization workshop booking platform. Customers discover workshops and reserve seats; organizations manage workshops, sessions, venues, staff, and reservations from an isolated workspace.

**Status:** Early development — local infrastructure and application scaffolding.

## Product direction

WorkshopOS is a multi-tenant SaaS platform with a public workshop directory, one global customer identity, organization workspaces, and separately authorized platform administration.

## Planned stack

- Web: Next.js App Router, React, TypeScript, Tailwind CSS
- API: Express 5, TypeScript, REST, OpenAPI
- Data: PostgreSQL, Prisma
- Async work: Redis, BullMQ, transactional outbox
- Quality: Jest, Supertest, Vitest, Testing Library, Playwright
- Local infrastructure: Docker Compose
- Monorepo: pnpm workspaces

## Repository layout

- apps/web — public, customer, organization, and platform-admin experiences
- apps/api — HTTP API and domain modules
- apps/worker — background job processors
- packages/contracts — shared API contracts and schemas
- docs — product, architecture, decisions, and operations

## Local setup

See [Local Development](docs/operations/LOCAL_DEVELOPMENT.md).

## Engineering principles

- Enforce organization boundaries in the API and database access layer.
- Treat PostgreSQL constraints and transactions as the final authority for booking integrity.
- Keep controllers thin and business rules in domain services.
- Never make external network calls inside database transactions.
- Make asynchronous handlers idempotent and observable.
- Test authorization, tenant isolation, and concurrent reservations against PostgreSQL.
- Keep the first release deliberately focused.

## Documentation

- Product specification: docs/product/PRODUCT_SPEC.md
- System architecture: docs/architecture/SYSTEM_ARCHITECTURE.md
- Database design: docs/architecture/DATABASE_DESIGN.md
- Security model: docs/architecture/SECURITY.md
- Roadmap: docs/operations/ROADMAP.md
- Architecture decisions: docs/decisions/README.md
