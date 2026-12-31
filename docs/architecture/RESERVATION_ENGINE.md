# M7 — Reservation Engine

## Status and scope

M7 turns public workshop discovery into a real, authenticated reservation lifecycle. It is API-first: the customer web UI must not expose a booking action until these contracts and their PostgreSQL integration tests are implemented and verified.

This milestone owns customer reservation creation and cancellation, capacity integrity, idempotency, and the reservation effects of organization-driven session cancellation. Organization participant operations and staff attendance management remain M8.

## Existing foundations

The current schema already provides:

- `sessions.capacity` and `sessions.reserved_count`, with a database check that reserved count remains between zero and capacity.
- A partial unique index on `(user_id, session_id)` for `CONFIRMED` reservations.
- A tenant-composite foreign key from reservations to sessions.
- User-scoped idempotency records unique on `(user_id, operation, key)`.
- Reservation references, audit logs, and an outbox event table.

Do not add a second booking table or duplicate tenant identity. Extend the existing models and migrations only when a concrete missing invariant requires it.

## Invariants

1. A reservation is created only for a future, scheduled session in an active organization and a published, public workshop.
2. Booking is open when `bookingOpensAt` is null or has passed, and not closed when `bookingClosesAt` is null or is still in the future. Booking must also stop at the session start.
3. A reservation quantity is a positive bounded integer. The API must define and enforce a per-reservation maximum (initial default: 8) rather than relying on an unbounded client value.
4. Capacity is allocated by a conditional PostgreSQL update, never by reading a count and then writing a new count in application code.
5. Reservation insertion, capacity allocation, idempotency response persistence, audit record, and outbox event (when emitted) belong to one database transaction.
6. A failed reservation insert rolls back the capacity allocation.
7. At most one confirmed reservation exists per customer/session. The database partial unique index remains the final authority.
8. A customer can read or cancel only reservations owned by the authenticated principal. Client-supplied user IDs are never ownership selectors.
9. Cancellation changes a confirmed reservation exactly once and releases its quantity exactly once.
10. A cancelled or completed session cannot accept new reservations.
11. Organization session cancellation must atomically cancel all still-confirmed reservations for that session and reconcile its reserved count to zero. It must not leave apparently confirmed customer reservations for a cancelled session.
12. Tenant membership and active-organization checks are performed on organization routes server-side; platform-admin grants are not treated as organization membership.

## HTTP contract

### Create a reservation

`POST /api/v1/me/reservations`

Authentication: bearer access token required.

Required header: `Idempotency-Key` (1–128 visible ASCII characters; reject missing, oversized, or malformed values).

Request body:

```json
{
  "sessionId": "uuid",
  "quantity": 1
}
```

Success: `201 Created`, with a safe reservation representation containing the reservation ID, reference, quantity, status, created timestamp, and session/workshop/organization summary. Never return internal idempotency data.

Expected failures:

- `400 VALIDATION_ERROR`: malformed body, quantity outside the supported range, or invalid idempotency header.
- `401 UNAUTHENTICATED`: no valid access token.
- `404 SESSION_NOT_FOUND`: session is not a public bookable resource; do not disclose private/draft/unlisted tenant resources.
- `409 SESSION_NOT_BOOKABLE`: session is cancelled/completed, in the past, or outside its booking window.
- `409 SESSION_FULL`: insufficient remaining capacity.
- `409 RESERVATION_ALREADY_EXISTS`: customer already has a confirmed reservation for this session.
- `409 IDEMPOTENCY_KEY_REUSED`: the same key was previously used with a different canonical request.
- `429 RATE_LIMITED`: reservation creation is rate limited.

A successful retry with the same key and same request returns the original persisted response and does not allocate capacity again. The same key with a different request must fail with a conflict.

### Cancel a reservation

`POST /api/v1/me/reservations/:reservationId/cancel`

Authentication: bearer access token required.

The customer identity comes exclusively from the token. Only a currently confirmed reservation owned by the customer can be cancelled. Cancellation is allowed only before the session starts. A successful first cancellation returns the updated reservation; repeated cancellation returns a deterministic `409 RESERVATION_NOT_CANCELLABLE` response (not a second capacity decrement).

The operation must lock/serialize on the session row, conditionally transition the reservation from `CONFIRMED` to `CANCELLED`, and decrement `reserved_count` by the reservation quantity in the same transaction.

## Transaction and concurrency design

### Reservation creation

1. Validate the body and idempotency key at the route boundary.
2. Compute a SHA-256 request hash from a stable canonical representation of operation name, session ID, and quantity. Do not hash arbitrary JSON property ordering.
3. In a Prisma transaction, create or claim the `IdempotencyRecord` for the authenticated user and operation.
4. If an existing record is found:
   - Reject a request-hash mismatch.
   - Return the stored response when complete and unexpired.
   - Treat an incomplete in-flight record as a retryable conflict; never execute the reservation twice.
5. Allocate capacity with one conditional SQL update equivalent to:
   `UPDATE sessions SET reserved_count = reserved_count + $quantity WHERE id = $sessionId AND status = 'SCHEDULED' AND starts_at > now() AND (booking_opens_at IS NULL OR booking_opens_at <= now()) AND (booking_closes_at IS NULL OR booking_closes_at > now()) AND reserved_count + $quantity <= capacity AND EXISTS (published public workshop joined to active organization) RETURNING ...`
6. If no row is returned, perform a safe classification read to distinguish a hidden/non-bookable session from a full session. This read is diagnostic only; it must not be used to allocate capacity.
7. Insert the confirmed reservation with a cryptographically generated, collision-resistant public reference.
8. Insert the audit event and persist the exact success response in the idempotency record.
9. Commit. Any failure rolls back every write in the transaction.

The conditional update is the concurrency gate. Competing requests serialize on the session row and re-evaluate the predicate after waiting. The partial unique index independently prevents duplicate active reservations by one customer. A uniqueness conflict must roll back the preceding capacity increment.

### Idempotency race handling

The unique database key is `(userId, operation, key)`. A concurrent duplicate request may lose the unique insert race. Catch only the specific unique constraint conflict, then read the winning record and compare the request hash. Do not turn unrelated Prisma errors into idempotency conflicts. Expired records may be reclaimed only through a transactionally safe delete/replace strategy; never delete an unexpired record to make a key reusable.

### Customer cancellation

1. Start a transaction and lock the owning session row using parameterized SQL.
2. Read the reservation scoped by both reservation ID and authenticated user ID.
3. Require `CONFIRMED` status and a session start later than the current database time.
4. Conditionally transition the reservation from `CONFIRMED` to `CANCELLED` with `cancelledAt`.
5. Decrement `sessions.reserved_count` by the exact reservation quantity, guarded against negative values.
6. Write the audit record and outbox event in the same transaction if the event is part of the implemented notification contract.
7. Commit. A failed conditional transition must not change capacity.

### Organization session cancellation

Keep the existing organization role authorization. Under a session-row lock, transition the session from `SCHEDULED` to `CANCELLED`, transition all its `CONFIRMED` reservations to `CANCELLED`, and set the session's reserved count to zero in one transaction. Record the actor and affected reservation count in the audit metadata. Customer cancellation and session cancellation must use the same session-first lock order to avoid deadlocks.

## Audit and privacy

Use existing audit conventions and avoid storing tokens, raw idempotency keys, passwords, or unnecessary customer personal data in audit metadata. Customer cancellation should record the authenticated actor, reservation target, and quantity. Session cancellation should record the organization actor and count of reservations transitioned.

Do not disclose whether a reservation belongs to another user. Use a not-found response for ownership mismatch. Public booking errors must not reveal draft/unlisted workshops or inactive organizations.

## Test strategy

All capacity and idempotency guarantees require PostgreSQL integration tests; mocked Prisma tests are not sufficient.

Required coverage:

- Unauthenticated create and cancel.
- Valid reservation creates one row and increments reserved count by exactly quantity.
- Quantity validation, including upper bound.
- Reject draft, unlisted, archived, inactive-organization, cancelled, completed, started, not-yet-open, and closed sessions.
- Reject full capacity without changing reserved count.
- Two concurrent customers competing for the final capacity: no oversell; exactly the allowed request succeeds.
- Same customer/session with different idempotency keys: only one confirmed reservation; losing transaction leaves no leaked capacity.
- Same idempotency key and same request: stable replay, one reservation, one capacity increment.
- Same key with different request: conflict and no second side effect.
- Concurrent same-key requests: one durable result and no duplicate allocation.
- Customer cannot cancel another customer's reservation.
- Concurrent/repeated cancellation: exactly one successful transition and one capacity release.
- Cancellation cannot drive reserved count negative.
- Session cancellation updates all confirmed reservations and sets reserved count to zero atomically.
- Session cancellation racing customer cancellation produces a consistent terminal state and no capacity drift.
- Audit records are written only for committed state transitions.

Test cleanup must remove reservations and idempotency records before their referenced users/organizations, and must not leave generated fixtures in the shared database.

## Implementation order

1. Add shared Zod schemas/types for create, cancel, and safe response payloads.
2. Implement a dedicated reservation service (or a clearly isolated section of customer service) with explicit transaction boundaries and typed domain errors.
3. Add customer create/cancel routes and apply the existing standard rate limiter to creation.
4. Repair organization session cancellation so reservation states and reserved count remain consistent.
5. Add PostgreSQL integration tests for normal behavior, failure paths, and concurrency.
6. Run formatting, API tests, typecheck, lint, migration validation, and full production build.
7. Only after the API gates pass, add the customer booking UI and connect it to these real endpoints.

## Explicit non-goals

- Payment processing, refunds, pricing, discount codes, waitlists, seat selection, and ticket transfers.
- Email delivery and notification dispatch (M9), though transactional outbox events may be recorded where the event contract is defined.
- Organization participant dashboards, attendance marking, and staff reservation operations (M8).
- Platform administration (M10).
