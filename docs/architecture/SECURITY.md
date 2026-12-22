# Security Model

## Trust boundaries

The browser is untrusted. All authorization and business validation happen in the API. The API is the only application component that accesses PostgreSQL. Organization context comes from authenticated identity and verified membership, never from an untrusted request parameter.

## Authentication

- Hash passwords with Argon2id.
- Access tokens are short-lived (target 10–15 minutes).
- Refresh tokens are high-entropy; store only hashes, rotate on use, revoke on logout, detect reuse.
- Check current session/revocation and current membership; do not rely on stale role claims.
- Password reset tokens are single-use, hashed at rest, and expire.
- Browser refresh uses HTTP-only, Secure, SameSite cookies; protect cookie-authenticated mutations with CSRF defenses and origin checks.
- Do not store long-lived bearer tokens in localStorage.

## Authorization

Authentication, role authorization, and resource authorization are separate.

- Platform-admin permissions are separate from organization membership.
- Organization operations require active membership and a specific permission.
- Owner-only operations include ownership and member/role administration.
- Customers can read/cancel only their own reservations.
- Resource IDs are never authorization credentials.
- Every tenant query is scoped and tested for cross-tenant access.

## API hardening

Helmet, explicit CORS allowlist, Redis rate limiting (stricter for auth/recovery), Zod validation, body-size limits, centralized errors, no stack traces/raw DB errors, structured log redaction, startup environment validation, TLS and secure cookie settings in deployment.

## Audit and verification

Audit actor, organization scope, action, target, timestamp, and minimal metadata for sensitive operations. Never log secrets. Test cross-tenant reads/writes, privilege escalation, owner-only actions, refresh rotation/reuse, password-reset replay, reservation ownership, rate limits, and revocation.
