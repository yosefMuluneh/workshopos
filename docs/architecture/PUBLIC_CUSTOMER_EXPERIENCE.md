# M6 — Public and Customer Experience

## Goal

Deliver the first usable customer-facing WorkshopOS journey: discover a public workshop, inspect its upcoming sessions, and view the signed-in customer's account and reservation history. Reservation creation and cancellation remain in M7; M6 must not mutate reservation capacity or lifecycle.

## API boundaries

### Public discovery

- `GET /api/v1/workshops`
  - Public, unauthenticated.
  - Return only workshops with `status = PUBLISHED`, `visibility = PUBLIC`, and an active organization.
  - Support normalized text search across workshop title/summary/description and organization name.
  - Support category filtering by category slug.
- `GET /api/v1/workshop-categories`
  - Public, unauthenticated.
  - Return only active categories used by at least one public, published workshop in an active organization.
  - Support bounded `page` and `pageSize` (default 1 and 12; maximum 48).
  - Return deterministic ordering with a stable secondary key; only include upcoming `SCHEDULED` sessions in summaries.
  - Return total count and page metadata in the same response contract.
  - Treat availability as advisory; do not expose private organization or venue data.

- `GET /api/v1/workshops/:organizationSlug/:workshopSlug`
  - Public, unauthenticated.
  - Resolve both slugs together; require an active organization and a published, PUBLIC workshop.
  - Return safe public workshop fields, category summary, and upcoming scheduled sessions.
  - Do not reveal drafts, unlisted workshops, archived organizations, or cross-tenant records.

### Customer account

- Reuse the existing bearer-token authentication and `GET /api/v1/auth/me` identity response.
- `GET /api/v1/me/reservations`
  - Authenticated; derive customer identity only from the access token.
  - Return only the current user's reservations, newest first, with bounded pagination and optional status filtering.
  - Include a safe summary of the session, workshop, organization, and venue needed for the customer's history.
  - Never accept a user ID from the client as an ownership selector.
  - Read-only in M6. Reservation creation/cancellation and capacity changes belong to M7.

## Web routes

- `/` and `/workshops`: public discovery entry and directory.
- `/workshops/[organizationSlug]/[workshopSlug]`: public detail.
- `/account`: customer identity/account overview.
- `/account/reservations`: authenticated reservation history with filters and pagination.
- `/account/reservations`: authenticated reservation history with a clear unauthenticated state.

Use Next.js Server Components for public data and initial page rendering. Keep interactive filters and pagination in small Client Components. Do not connect the web app directly to PostgreSQL. Keep access tokens out of URLs, logs, and persistent browser storage. Keep browser authentication same-origin through Next.js route handlers that proxy to the API and forward the API's HttpOnly refresh cookie plus readable CSRF cookie to the web origin.

## UX and accessibility

- Every data view has explicit loading, error, and empty states.
- Search and category filters are keyboard-operable and have visible labels.
- Pagination preserves filters in the URL and provides a meaningful result count.
- Detail pages distinguish no upcoming sessions from request failures.
- Layouts work at narrow mobile widths and desktop widths; controls have visible focus styles and semantic headings/landmarks.
- Use text labels in addition to color for session state and availability.

## Suggested implementation sequence

1. Add shared Zod query/response contracts and public discovery service/routes.
2. Add API integration tests for visibility, filtering, pagination, detail lookup, and tenant isolation.
3. Add the authenticated reservation-history read endpoint and ownership tests.
4. Add a typed web API client and public directory/detail pages.
5. Add the minimal customer sign-in/session client and account/history pages.
6. Add responsive states, browser tests, and complete the M6 merge gates.

## Out of scope

- Creating, modifying, or cancelling reservations.
- Seat allocation, idempotency, and oversell prevention (M7).
- Organization management UI (M8).
- Email delivery and notifications (M9).
- Platform administration (M10).
