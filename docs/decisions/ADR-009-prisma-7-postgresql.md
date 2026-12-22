# ADR-009: Prisma ORM 7 with PostgreSQL

- Status: Accepted
- Date: 2026-12-22

## Context

WorkshopOS needs a typed data-access layer and versioned SQL migrations while preserving PostgreSQL as the authority for tenant integrity and reservation concurrency. Prisma ORM 8 is currently a release candidate; its API and package model are still subject to change.

## Decision

Use the supported Prisma ORM 7 line with the PostgreSQL driver adapter. Pin the Prisma CLI and client/adapter to the same exact 7.x release. Use the ESM `prisma-client` generator with an explicit generated output path. Keep schema and migrations in `apps/api/prisma`.

## Consequences

- Database URL is configured in `prisma.config.ts`; runtime adapter receives the connection string explicitly.
- `prisma generate` is an explicit step in build/typecheck scripts.
- PostgreSQL-specific integrity rules that are not represented in the Prisma schema are committed in SQL migrations and documented.
- Revisit Prisma ORM 8 only after its stable release and a deliberate compatibility evaluation.
