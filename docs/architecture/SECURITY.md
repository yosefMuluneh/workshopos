# Security Model

## Trust boundaries

The browser is untrusted. All authorization and business validation happen in the API. The API is the only application component that accesses PostgreSQL. Organization context comes from authenticated identity and verified membership, never from an untrusted request parameter.

## Authentication

- Passwords use Argon2id (19 MiB memory, two iterations, one lane); API input is limited to 12–128 characters.
- Access JWTs are short-lived (15 minutes by default), signed with HS256, and carry issuer, audience, subject, token type, and backing refresh-session ID.
- Every authenticated request checks the current user and backing refresh-session row. Session revocation immediately invalidates existing access tokens.
- Refresh tokens are high-entropy opaque values; only SHA-256 hashes are stored. Rotation is transactional, and replay of a revoked token revokes that device's session family while leaving other devices signed in.
- Browser refresh uses HTTP-only, Secure-in-production, SameSite=Lax cookies scoped to auth routes. Protect cookie-authenticated mutations with exact Origin validation and double-submit CSRF defenses.
- Do not store long-lived bearer tokens in localStorage.
- Password reset tokens are single-use, hashed at rest, and expire. Password changes revoke all sessions and invalidate outstanding reset tokens.
- Reset delivery intent is transactionally persisted in the outbox; the token is encrypted with AES-256-GCM. The worker decrypts tokens only for delivery and uses provider idempotency keys.

## Authorization

Authentication, role authorization, and resource authorization are separate.

- Platform-admin permissions are separate from organization membership.
- Organization operations require active membership and a specific permission.
- Owner-only operations include ownership and member/role administration.
- Customers can read/cancel only their own reservations.
- Resource IDs are never authorization credentials.
- Every tenant query is scoped and tested for cross-tenant access.

## API hardening

- Helmet and an explicit CORS allowlist.
- Redis-backed authentication rate limits (10 attempts per IP per 15 minutes; recovery 5) and per-account reset cooldown.
- Zod validation and body-size limits.
- Centralized errors; never expose stack traces or raw database errors.
- Structured JSON request and worker logs. Request logs omit query strings, headers, and bodies; worker logs omit recipient addresses, message bodies, tokens, and raw email-provider response bodies. Never log secrets or authentication material.
- Startup environment validation.
- TLS and secure cookie settings in deployment.

## Audit and verification

Audit sensitive operations with actor, organization scope, action, target, timestamp, and minimal metadata. Authentication audit events include registration, login, refresh, logout, session revocation, refresh-token reuse, and password-reset lifecycle events. Never log secrets.

Test:

- Cross-tenant reads and writes.
- Privilege escalation and owner-only actions.
- Reservation ownership.
- Refresh rotation, replay detection, and session revocation.
- Password-reset replay and CSRF/origin checks.
- Account enumeration behavior and rate limits.

## Additional audit and authorization verification requirements

Audit sensitive operations with actor, organization scope, action, target,
timestamp, and minimal metadata. Never log secrets.

Verify:

- Cross-tenant reads and writes.
- Privilege escalation and owner-only operations.
- Reservation ownership.
- Authentication lifecycle events, refresh-token reuse, and session revocation.
- Password-reset replay, CSRF/origin checks, and account enumeration behavior.
- Rate limits and authorization boundaries.
