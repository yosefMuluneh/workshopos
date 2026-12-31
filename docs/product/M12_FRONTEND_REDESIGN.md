# M12 — Frontend product redesign

## Product objective

Replace the current public-site-only presentation with a coherent multi-tenant product experience. The interface must make three product surfaces unmistakably different while sharing one accessible design system:

1. Customer experience: discover workshops, inspect real session information, reserve places, and manage personal reservations.
2. Organization workspace: manage one selected organization, its workshops, sessions, venues, reservations, participants, invitations, and members according to the authenticated membership role.
3. Platform administration: a separately authorized control plane for platform metrics, organizations, and users. Platform privileges must never be inferred from organization membership.

The redesign must preserve existing API behavior and use persisted API data only. No demo metrics, invented availability, fake ratings, or simulated successful mutations.

## Information architecture and route inventory

### Public and customer routes

| Route                                        | Purpose                                         | Data / behavior                                                                                                                         |
| -------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| /                                            | Public discovery landing and workshop directory | Published public workshops, categories, URL-backed search and pagination                                                                |
| /workshops/[organizationSlug]/[workshopSlug] | Workshop detail                                 | Published workshop description and real upcoming sessions                                                                               |
| /account                                     | Customer account overview or sign-in            | Authenticated user and reservation summary                                                                                              |
| /account/reservations                        | Customer reservation history                    | Authenticated reservation list and status filters                                                                                       |
| /account/settings                            | Not exposed                                     | The current API has no customer profile-update or account-settings contract; do not present an editable settings route until one exists |

### Organization workspace routes

| Route                                                         | Purpose                                | Required API                                           |
| ------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------ |
| /workspace                                                    | Membership-aware organization selector | GET /api/v1/organizations                              |
| /workspace/[organizationId]                                   | Organization dashboard                 | GET /api/v1/organizations/:id/workspace/dashboard      |
| /workspace/[organizationId]/workshops                         | Workshop catalogue and lifecycle       | Operations workshop list/create/update/publish/archive |
| /workspace/[organizationId]/sessions                          | Session schedule and capacity          | Operations session list/create/update/cancel/complete  |
| /workspace/[organizationId]/venues                            | Venue management                       | Operations venue list/create/update/deactivate         |
| /workspace/[organizationId]/reservations                      | Reservation operations                 | Workspace reservation list/detail/cancel               |
| /workspace/[organizationId]/sessions/[sessionId]/participants | Participant list and attendance        | Workspace participant list and attendance mutation     |
| /workspace/[organizationId]/team                              | Membership and invitations             | Organization member and invitation APIs                |
| /workspace/[organizationId]/settings                          | Organization profile                   | Organization read/update APIs                          |

### Platform administration routes

| Route                   | Purpose                              | Required API                                       |
| ----------------------- | ------------------------------------ | -------------------------------------------------- |
| /platform               | Platform overview                    | Platform metrics                                   |
| /platform/organizations | Organization directory and lifecycle | Platform organization list/detail/activate/suspend |
| /platform/users         | User directory and lifecycle         | Platform user list/detail/activate/suspend         |

Platform routes are protected by platform-admin API authorization. The frontend may hide links based on available capability data, but the API remains the authority. Do not expose platform controls merely because a user is an organization owner.

## Experience principles

- Role and tenant clarity: persistent organization identity in workspace navigation, explicit organization switching, role-aware actions, and no cross-tenant data mixing.
- Progressive density: public discovery is visual and editorial; workspace screens are compact, operational, scannable, and table/list oriented; platform administration is information-dense and audit-conscious.
- Responsive by design: mobile navigation becomes a real accessible drawer; data tables become readable cards or horizontally scrollable only where appropriate; all primary actions remain reachable.
- Truthful states: every data screen includes loading, empty, error, forbidden, and stale/refresh behavior. Mutations show pending, success, and actionable error states.
- Accessible interaction: semantic landmarks, labelled controls, keyboard navigation, focus visibility, reduced-motion support, contrast, and no color-only status indicators.
- Performance: Server Components for public pages and server-fetchable data; Client Components only for interaction. Avoid adding large UI dependencies without a clear need.

## Visual system direction

A refined, contemporary workshop brand: warm neutral canvas, deep forest-green primary actions, restrained mineral/olive accents, ink typography, crisp borders, and deliberate editorial display typography. Avoid excessive rounded cards, decorative gradients, generic dashboard widgets, and repeated oversized pottery illustrations. Use a consistent 8px spacing rhythm, clear type scale, compact data typography, and a small set of semantic status colors.

### Shared foundations

- Design tokens for canvas, surface, elevated surface, ink, muted text, border, primary, success, warning, danger, focus, spacing, radius, shadow, and typography.
- Shared primitives: Button, IconButton, Input, Select, Textarea, Badge, Card/Panel, PageHeader, EmptyState, ErrorState, Skeleton, Dialog, Dropdown, Tabs, DataTable, Pagination, and Toast.
- Shared authenticated shell with responsive mobile navigation, top bar, account menu, organization switcher, breadcrumbs, and clear active-route state.
- Separate customer navigation, organization workspace navigation, and platform administration navigation.

## Role-aware navigation and permissions

- Customer: Explore, My reservations, Account.
- Organization OWNER/ADMIN: Overview, Workshops, Sessions, Reservations, Venues, Team, Settings.
- WORKSHOP_MANAGER: Overview, Workshops, Sessions, Reservations, Venues; no member/role administration unless API explicitly permits.
- STAFF: Overview, Sessions, Reservations/Participants; attendance controls only where allowed; no owner/admin settings.
- Platform administrator: Platform overview, Organizations, Users. This surface is independent from organization membership.

Navigation visibility is a usability feature, not an authorization boundary. Handle 401 by returning to sign-in, 403 with an explicit permission state, 404 with a not-found state, and 409 with a refresh/retry message.

## API integration contract

- Use the existing AuthProvider.apiFetch for authenticated calls and its access-token refresh behavior.
- Add a narrow same-origin Next.js API proxy for required /api/v1 paths; forward only the Authorization header and safe content negotiation headers, never browser cookies or arbitrary request headers to the API.
- Validate API payloads with shared @workshopos/contracts schemas. Add missing schemas to contracts instead of duplicating unchecked frontend shapes.
- Do not store access tokens in localStorage or URL parameters.
- All organization API calls must include the selected organization ID and rely on backend membership checks.
- Keep platform-admin requests separate from organization workspace requests.
- Respect server pagination and filters; do not fetch unbounded lists.

## Delivery sequence

1. Foundation and design system: tokens, typography, buttons/fields/statuses, shell primitives, mobile navigation, API proxy, and route-level loading/error/empty patterns.
2. Customer experience: redesign discovery, workshop detail, account and reservations; preserve URL-backed search and real API data.
3. Organization workspace: selector, dashboard, workshops, sessions, venues, reservations/participants, team/invitations, settings; implement role-aware navigation and actions.
4. Platform administration: overview, organization/user lists, lifecycle confirmation flows, permission/error handling.
5. Quality: unit/component tests, route/API integration tests, browser E2E for customer and organization journeys, accessibility and responsive checks, production build and CI.

## Acceptance criteria

- Every route above either works against a real API or is clearly marked as not yet supported; no fake data or dead controls.
- A user with multiple memberships can switch organizations and sees only the selected tenant's data.
- Customer, organization, and platform navigation are separate.
- Role restrictions match backend capabilities; forbidden mutations are not presented as available actions.
- All primary journeys work on narrow mobile and desktop viewports.
- Loading, empty, error, forbidden, and mutation feedback are consistent.
- Existing auth, reservation, and API contracts remain compatible.
- Formatting, lint, typecheck, tests, build, and production smoke checks pass.

## Implementation checkpoint — M12 feature branch

The customer directory and workshop detail pages use public API data. Public session summaries now include persisted capacity, booking-window timestamps, and venue name/address/timezone so the interface can show remaining places, booking state, and venue-local times without inventing availability. Reservation quantity choices are capped by the latest published remaining capacity; the reservation API remains authoritative.

The organization workspace now includes workshop create/edit/publish/archive, session create/edit/complete/cancel, venue create/edit/deactivate, member role and invitation management, reservation detail summaries, manager-only reservation cancellation, and session participant/attendance views. The workspace shell supplies the selected membership role to its screens and blocks routes outside that role's navigation permissions. Staff can record attendance but do not see manager-only cancellation or session mutation controls.

Public and organization navigation now have small-screen menu controls. Workshop directory artwork uses varied illustrations rather than repeating the same pottery graphic on every card.

Still required before calling M12 fully complete: browser-level customer and organization journey tests, keyboard/screen-reader review, and real narrow-viewport verification. The final CI run and production-stack smoke checks have passed. No customer account-settings screen is exposed because the API does not currently support customer profile updates.
