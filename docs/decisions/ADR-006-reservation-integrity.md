# ADR-006: Atomic Reservation Capacity

- Status: Accepted
- Date: 2026-12-22

## Context

Two customers may attempt to reserve the final seats concurrently. UI availability checks cannot prevent overselling.

## Decision

Allocate capacity with a conditional PostgreSQL update inside the same transaction that creates the reservation. Use conditional state transitions for cancellation, an active-reservation uniqueness constraint, and user-scoped idempotency records.

## Consequences

PostgreSQL is the final authority. Transaction rollback must undo both counter update and reservation insert. Concurrency tests run against real PostgreSQL. Cancellation releases capacity exactly once.
