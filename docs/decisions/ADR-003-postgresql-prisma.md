# ADR-003: PostgreSQL and Prisma

- Status: Accepted
- Date: 2026-12-22

## Context

The domain contains relational ownership, reservations, capacity constraints, audit history, and concurrent writes. Transactional integrity is a first-order requirement.

## Decision

Use PostgreSQL as the durable source of truth and Prisma as the TypeScript persistence layer. Use explicit SQL migrations for database features that cannot be expressed safely or clearly in the Prisma schema.

## Consequences

Referential integrity and transactions are enforced by the database. Reservation-critical operations may use parameterized SQL/conditional updates. Prisma and PostgreSQL versions are pinned and upgraded deliberately.
