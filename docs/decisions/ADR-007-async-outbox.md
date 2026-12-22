# ADR-007: Transactional Outbox and Idempotent Jobs

- Status: Accepted
- Date: 2026-12-22

## Context

Invitations and future notifications must not be lost when a process crashes between committing business state and publishing a queue job.

## Decision

Write an outbox event in the same database transaction as the business change. A dispatcher publishes pending events to BullMQ. Consumers are idempotent and use bounded retries with backoff. Queue delivery is assumed to be at-least-once.

## Consequences

No network calls occur inside business transactions. Outbox dispatch and processing require observability and retry policies. Duplicate job delivery is expected and must be safe.
