# Workshop Operations

M5 adds organization-scoped operational APIs for categories, workshops, venues, and sessions. All organization operations require an authenticated user with an active membership in an active organization.

## Authorization

- OWNER, ADMIN, and WORKSHOP_MANAGER can create and manage workshops, venues, and sessions.
- STAFF can read organization workshops, venues, and sessions but cannot mutate them.
- Category discovery is read-only and returns active global categories. Category administration is reserved for the platform administration milestone.
- An organization ID is a selector, never proof of access. Every operational query includes the organization ID.

## Workshop lifecycle

- New workshops start in DRAFT.
- Only DRAFT workshops can be published.
- Publishing requires at least one future SCHEDULED session and an active category when a category is assigned.
- Published workshops can be archived. Draft workshops may also be archived.
- Archived workshops are immutable and cannot be published again through the M5 API.
- Slugs are normalized and unique within an organization.
- Visibility is PUBLIC or UNLISTED; public discovery is implemented in M6.

## Venues

- Venues belong to one organization and may have an IANA timezone override.
- Sessions can only reference an active venue in the same organization.
- Venue deactivation is blocked while future scheduled sessions still use it.
- The database tenant trigger remains the final guard against cross-organization venue references.

## Session scheduling

- Session start must be in the future and end must be after start.
- Capacity must be a positive whole number.
- Booking opens before the session starts; booking closes no later than the start and after the opening time.
- Scheduled sessions cannot overlap at the same venue. The service locks the venue row before checking for conflicts so concurrent session creation/updates serialize on that venue.
- Sessions can be edited only while SCHEDULED.
- A scheduled session can be cancelled, or marked COMPLETED only after its end time has passed.
- Capacity cannot be reduced below the current reserved count.

## API

All organization endpoints require an Authorization Bearer access token.

| Method | Path                                                                | Purpose                                   |
| ------ | ------------------------------------------------------------------- | ----------------------------------------- |
| GET    | /api/v1/categories                                                  | List active categories                    |
| GET    | /api/v1/organizations/:organizationId/workshops                     | List organization workshops               |
| POST   | /api/v1/organizations/:organizationId/workshops                     | Create a draft workshop                   |
| GET    | /api/v1/organizations/:organizationId/workshops/:workshopId         | Read a workshop and its sessions          |
| PATCH  | /api/v1/organizations/:organizationId/workshops/:workshopId         | Update a non-archived workshop            |
| POST   | /api/v1/organizations/:organizationId/workshops/:workshopId/publish | Publish a draft workshop                  |
| POST   | /api/v1/organizations/:organizationId/workshops/:workshopId/archive | Archive a workshop                        |
| GET    | /api/v1/organizations/:organizationId/venues                        | List venues                               |
| POST   | /api/v1/organizations/:organizationId/venues                        | Create a venue                            |
| PATCH  | /api/v1/organizations/:organizationId/venues/:venueId               | Update a venue                            |
| POST   | /api/v1/organizations/:organizationId/venues/:venueId/deactivate    | Deactivate a venue                        |
| GET    | /api/v1/organizations/:organizationId/sessions                      | List sessions; optional workshopId filter |
| POST   | /api/v1/organizations/:organizationId/sessions                      | Schedule a session                        |
| PATCH  | /api/v1/organizations/:organizationId/sessions/:sessionId           | Update a scheduled session                |
| POST   | /api/v1/organizations/:organizationId/sessions/:sessionId/cancel    | Cancel a scheduled session                |
| POST   | /api/v1/organizations/:organizationId/sessions/:sessionId/complete  | Complete an elapsed session               |

All mutations write audit events. Reservation allocation, customer discovery, and email delivery are intentionally deferred to M6, M7, and M9 respectively.

## Verification

Run the operations integration tests against PostgreSQL, then run workspace formatting, lint, typecheck, tests, and production builds before merging.
