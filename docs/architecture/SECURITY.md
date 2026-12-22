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
- Reset delivery intent is transactionally persisted in the outbox; the token is encrypted with AES-256-GCM. The worker/email adapter is delivered in M9.

## Authorization

Authentication, role authorization, and resource authorization are separate.

- Platform-admin permissions are separate from organization membership.
- Organization operations require active membership and a specific permission.
- Owner-only operations include ownership and member/role administration.
- Customers can read/cancel only their own reservations.
- Resource IDs are never authorization credentials.
- Every tenant query is scoped and tested for cross-tenant access.

## API hardening

Helmet, explicit CORS allowlist, Redis-backed auth rate limits (10 attempts per IP per 15 minutes; recovery 5), per-account reset cooldown, Zod validation, body-size limits, centralized errors, no stack traces/raw DB errors, structured log redaction, startup environment validation, TLS and secure cookie settings in deployment.

## Audit and verification

Audit authentication registration, login, refresh, logout, session revocation, refresh-token reuse, and password-reset lifecycle events. Never log secrets. Test refresh rotation/reuse, password-reset replay, CSRF/origin checks, session revocation, account enumeration behavior, rate limits, and later cross-tenant authorization.
