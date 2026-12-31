# Background delivery worker

WorkshopOS uses the PostgreSQL outbox as the durable source of truth for asynchronous notifications. Business changes and their outbox rows are committed in the same database transaction. The worker polls this table directly; Redis is not a delivery dependency.

## Local development

Start PostgreSQL and Redis, apply migrations, then run the API and worker in separate terminals:

```bash
pnpm infra:up
pnpm --filter @workshopos/api db:deploy
pnpm dev:api
pnpm dev:worker
```

The default `EMAIL_PROVIDER=console` provider does not send mail. It writes only the outbox event ID, event type, and subject to the worker log; recipient addresses, message bodies, and token-bearing links are deliberately excluded. Use a local email-capture service if you need to inspect rendered messages during development.

## Production configuration

The worker requires the same `DATABASE_URL` and `AUTH_TOKEN_ENCRYPTION_KEY` as the API. It publishes a per-instance heartbeat to `worker_heartbeats`; API readiness fails if no running worker has reported within `WORKER_HEARTBEAT_MAX_AGE_SECONDS`. Set `WORKER_INSTANCE_ID` only when you need a stable operator-visible instance label; otherwise the worker uses its hostname and process ID. It also requires:

- `APP_BASE_URL`: public HTTPS origin used to construct customer links.
- `EMAIL_PROVIDER=resend`.
- `EMAIL_API_KEY`: Resend API key.
- `EMAIL_FROM`: verified sender identity.
- Optional tuning: `WORKER_POLL_INTERVAL_MS`, `WORKER_BATCH_SIZE`, and `WORKER_MAX_ATTEMPTS`.

Use the same token-encryption key across API instances and workers. Rotate it only with a coordinated migration plan for outstanding password-reset and invitation events. Never put raw invitation or password-reset tokens in event payloads; the API encrypts them with AES-256-GCM before writing the outbox row.

## Delivery and recovery semantics

1. The worker claims due rows in a short transaction using `FOR UPDATE SKIP LOCKED`, increments the attempt count, and assigns a five-minute lease.
2. It sends messages outside the claim transaction so network calls do not hold database locks.
3. Successful sends set `published_at`. Resend requests use the outbox event ID as an idempotency key.
4. Transient failures clear the lease and set `available_at` using bounded exponential backoff (15 seconds through one hour).
5. Invalid payloads and non-retryable provider 4xx responses move directly to `failed_at`; exhausted retries do the same.
6. A worker crash leaves a lease that another worker can reclaim after five minutes.
7. Each worker instance updates its heartbeat while polling and marks itself `STOPPED` during graceful shutdown. Abrupt termination is detected when its heartbeat becomes stale.

This is an at-least-once delivery pipeline. Provider idempotency reduces duplicate sends when a worker crashes after the provider accepts a message but before PostgreSQL records success. Do not assume arbitrary email providers offer the same idempotency guarantees.

## Event catalog

| Event                             | Delivery                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `auth.password_reset.requested`   | Password-reset link                                                              |
| `organization.invitation.created` | Organization invitation link                                                     |
| `reservation.created`             | Reservation confirmation                                                         |
| `reservation.cancelled`           | Customer cancellation notice, including organization-driven session cancellation |
| `reservation.attendance_recorded` | Attendance outcome                                                               |

Outbox events are inserted in the same transaction as their associated reservation, invitation, attendance, or password-reset mutation. An event cannot be delivered for a transaction that later rolls back.

## Operations

Inspect pending, failed, and old events:

```sql
SELECT id, event_type, attempts, available_at, locked_at, failed_at, last_error
FROM outbox_events
WHERE published_at IS NULL
ORDER BY occurred_at;
```

Requeue a failed event only after correcting its underlying cause and confirming that its payload is still valid:

```sql
UPDATE outbox_events
SET failed_at = NULL,
    attempts = 0,
    available_at = CURRENT_TIMESTAMP,
    locked_at = NULL,
    last_error = NULL
WHERE id = '<event-id>'
  AND published_at IS NULL;
```

Expired invitation and password-reset links are deliberately marked as failed instead of sending unusable links. Create a fresh invitation or request a fresh password-reset email rather than requeueing an expired event.
