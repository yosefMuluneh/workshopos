# M8 — Organization Workspace API

## Purpose

M8 provides the organization-side operational view of reservations and participants. It extends the M4 membership boundary and M5 operations APIs without creating a second reservation model. Customer identity remains global; every workspace query is scoped to the organization selected in the URL and authorized through the authenticated user's active membership.

## Role policy

| Capability                                                         | Owner | Admin | Workshop Manager | Staff |
| ------------------------------------------------------------------ | ----: | ----: | ---------------: | ----: |
| Read organization dashboard                                        |   Yes |   Yes |              Yes |   Yes |
| Read reservations and participant details                          |   Yes |   Yes |              Yes |   Yes |
| Cancel a confirmed reservation before session start                |   Yes |   Yes |              Yes |    No |
| Mark a started session's confirmed reservation ATTENDED or NO_SHOW |   Yes |   Yes |              Yes |   Yes |
| Change workshop/session configuration                              |   Yes |   Yes |              Yes |    No |
| Manage members and invitations                                     |   Yes |    No |               No |    No |

Platform-admin grants do not substitute for organization membership. A user who is not an active member receives a not-found response for workspace resources. A suspended organization is unavailable to all member workspace routes.

## API

All routes require a bearer access token.

| Method | Path                                                                                   | Purpose                                              |
| ------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| GET    | /api/v1/organizations/:organizationId/workspace/dashboard                              | Persisted organization metrics and upcoming sessions |
| GET    | /api/v1/organizations/:organizationId/workspace/reservations                           | Paginated, filterable reservation list               |
| GET    | /api/v1/organizations/:organizationId/workspace/reservations/:reservationId            | Reservation and participant detail                   |
| POST   | /api/v1/organizations/:organizationId/workspace/reservations/:reservationId/cancel     | Manager cancellation with one capacity release       |
| GET    | /api/v1/organizations/:organizationId/workspace/sessions/:sessionId/participants       | Session participant list                             |
| PATCH  | /api/v1/organizations/:organizationId/workspace/reservations/:reservationId/attendance | Mark a confirmed reservation ATTENDED or NO_SHOW     |

### Reservation list filters

- page: positive integer, default 1.
- pageSize: positive integer, default 25, maximum 100.
- status: CONFIRMED, CANCELLED, ATTENDED, NO_SHOW, or EXPIRED.
- sessionId: UUID.
- search: case-insensitive customer display-name or email match.
- from and to: ISO-8601 timestamps applied to reservation creation time. If both are supplied, from must not be later than to.

The API returns a stable createdAt DESC, id DESC ordering and a pagination object with total count and page count. Reservation and participant queries always include organizationId in their database predicates.

### Attendance lifecycle

Attendance is an organization operation, not a customer cancellation. Only a CONFIRMED reservation can transition to ATTENDED or NO_SHOW, and only after its session has started. CANCELLED, ATTENDED, and NO_SHOW are terminal for this endpoint. Attendance does not release capacity. The operation locks the session row before changing reservation state, matching M7's cancellation lock order.

### Organization cancellation

OWNER, ADMIN, and WORKSHOP_MANAGER may cancel a confirmed reservation before the session starts. The reservation transition and exact capacity decrement occur in one transaction. STAFF may not cancel reservations. Repeated cancellation or cancellation after session start returns a conflict and never decrements capacity twice.

## Dashboard semantics

Dashboard numbers are calculated from persisted records:

- Workshop counts by DRAFT, PUBLISHED, and ARCHIVED.
- Session counts by SCHEDULED, CANCELLED, and COMPLETED, plus future scheduled sessions.
- Reservation counts by CONFIRMED, CANCELLED, ATTENDED, NO_SHOW, and EXPIRED.
- Upcoming total capacity, reserved seats, and remaining seats from scheduled future sessions.
- A bounded upcoming-session list ordered by start time.

No placeholder counts, estimated attendance, or client-side-only metrics are returned. Every response includes a generation timestamp.

## Security and tenant isolation

- Validate organization, session, and reservation UUIDs at the route boundary.
- Resolve active membership and active organization for every workspace operation.
- Use role checks in the service layer; hiding buttons in the UI is not authorization.
- Scope all reservation lookups by both organization ID and reservation ID.
- Scope participant lookups by both organization ID and session ID.
- Do not reveal whether a foreign-tenant reservation exists.
- Do not expose password hashes, token hashes, idempotency records, or audit internals.
- Write audit events in the same transaction as cancellation and attendance changes.
- Use the same session-first row-lock order as M7 to serialize cancellation and attendance against reservation lifecycle changes.

## Verification

PostgreSQL integration tests must cover tenant isolation, role boundaries, filtering/pagination, dashboard aggregates, attendance transitions, cancellation capacity release, and concurrent cancellation. The workspace CI gate must pass formatting, lint, typecheck, integration tests, and production build.
