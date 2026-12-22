# WorkshopOS — Product Specification

**Status:** Release 1 baseline | **Model:** Multi-organization SaaS

## Product definition

WorkshopOS lets people discover and book workshops offered by independent organizations. Each organization has a private workspace for its profile, workshops, schedules, venues, staff, and reservations. Customers use one global account to book across organizations. Platform administration is a separate authorization domain.

## Experiences

1. Public directory: browse, search, filter, and inspect published workshops and sessions.
2. Customer workspace: manage profile, reservations, booking references, and eligible cancellations.
3. Organization workspace: configure an organization, invite staff, manage workshops/sessions, and administer reservations.
4. Platform administration: inspect users and organizations, activate/suspend organizations, and view basic platform metrics.

## Roles

- Customer: global identity; manages only their own reservations.
- Owner: full organization administration, including staff and invitations.
- Admin: manages workshops, sessions, venues, and reservations, but not ownership or platform controls.
- Staff: limited operational role with explicitly permitted tasks.
- Platform admin: platform-level permissions; not automatically an organization member.

A user may have different memberships and roles across organizations. Every tenant-scoped operation verifies active membership and permission on the server.

## Release 1 scope

- Registration, sign-in/out, password recovery.
- Public workshop discovery, search, category filters, pagination, detail and session availability.
- Authenticated reservations for one or more seats, booking reference, history, cancellation.
- Organization creation/profile, dashboard, workshop draft/publish/archive, sessions, venues, reservations/participants.
- Staff invitations, role changes, and membership removal.
- Platform organization/user lookup, activation/suspension, basic statistics.
- Tenant isolation, atomic capacity, idempotency, audit events, API docs, automated tests, Docker, and CI.

## Deferred scope

**Release 2:** waitlists, invitation offers, check-in, CSV exports, email verification, booking/cancellation notifications, reminders, activity history, richer analytics, advanced policies, image management.

**Release 3:** payments/refunds, subscriptions, custom branding, recurring schedules, discount codes/campaigns, calendar integrations.

Not initially: microservices, Kubernetes, AI recommendations, chat, native apps, multi-region infrastructure, or payment-dependent reservation states.

## Domain and lifecycle rules

- Workshop is the reusable offering; Session is a specific scheduled occurrence. Capacity belongs to a session.
- Workshop states: DRAFT, PUBLISHED, ARCHIVED. Publishing requires valid details and at least one eligible scheduled session.
- Session states: SCHEDULED, CANCELLED, COMPLETED. A session is not bookable after cancellation, registration deadline, or start.
- Store instants in UTC; each organization has an IANA timezone.
- Reservation states initially: CONFIRMED, CANCELLED. Attendance is a separate check-in record.
- Free reservations confirm immediately after capacity allocation.
- One active reservation per customer/session; quantity is a positive integer with a configured maximum.
- Cancellation is explicit and releases capacity exactly once.
- Availability shown in the UI is advisory; the database transaction is authoritative.
- Booking requires authentication.
- Organizations with historical reservations are suspended/archived, not hard-deleted.
- Session cancellation/rescheduling with bookings is explicit, audited, and eventually notifies affected customers.

## Success criteria

A customer can discover and reserve a workshop; an organization can manage workshops and participants; platform admins can manage organizations; and automated tests prove tenant isolation and capacity integrity under concurrent requests.
