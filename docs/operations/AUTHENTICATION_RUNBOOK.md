# Authentication Runbook

## API surface

All routes are under `/api/v1/auth`.

| Method | Route                  | Purpose                                                  |
| ------ | ---------------------- | -------------------------------------------------------- |
| POST   | `/register`            | Create a customer account and establish a session        |
| POST   | `/login`               | Verify credentials and establish a session               |
| POST   | `/refresh`             | Rotate the refresh token                                 |
| POST   | `/logout`              | Revoke the current device's refresh-token family         |
| POST   | `/logout-all`          | Revoke every active session for the current user         |
| GET    | `/me`                  | Return the authenticated user                            |
| GET    | `/sessions`            | List the current user's active sessions                  |
| DELETE | `/sessions/:sessionId` | Revoke one of the current user's device session families |
| POST   | `/password/forgot`     | Request password recovery                                |
| POST   | `/password/reset`      | Consume a one-time reset token and change the password   |

## Browser client flow

1. Send registration/login JSON with the configured `Origin` and `credentials: 'include'`.
2. Keep the returned `accessToken` in memory. Keep the returned `csrfToken` in memory as well; it is also mirrored in the readable `workshopos_csrf` cookie.
3. Send authenticated API requests with `Authorization: Bearer <accessToken>`.
4. For refresh/logout/logout-all, include credentials, the exact `Origin`, and `x-csrf-token: <csrfToken>`. Refresh rotates both cookies and returns the next access and CSRF tokens.
5. If the API returns 401, attempt one refresh. If refresh fails, clear in-memory tokens and require sign-in.

The refresh cookie is HTTP-only and scoped to `/api/v1/auth`. The CSRF cookie is readable and scoped to `/` so a same-origin web client can read it. The JSON CSRF token also supports a frontend on a separate subdomain where browser cookie visibility is isolated.

Example registration request:

```http
POST /api/v1/auth/register
Origin: https://app.example.com
Content-Type: application/json

{
  "email": "customer@example.com",
  "password": "a-long-passphrase-here",
  "displayName": "Workshop Customer"
}
```

## Session model

- Access tokens are HS256 JWTs with a 15-minute default lifetime, issuer, audience, subject, token type, and refresh-session ID.
- Every authenticated request checks the backing refresh-session row and active user status. Revocation therefore takes effect immediately rather than waiting for JWT expiry.
- Refresh tokens are 256-bit opaque values. Only SHA-256 hashes are persisted.
- Refresh is single-use. Rotation revokes the old row and creates its successor in one database transaction. Reuse of a revoked token revokes the affected device's session family without signing out the user's other devices.
- Browser refresh tokens are HTTP-only cookies scoped to `/api/v1/auth`; JavaScript cannot read them. Access tokens are returned to the client and should remain in memory, not localStorage.
- The API returns the CSRF token in registration/login/refresh JSON and also sets a readable CSRF cookie at `/`; clients send the token in `x-csrf-token`. Cookie-authenticated mutations require an exact allowed Origin and a matching double-submit cookie/header pair. Returning the token also supports frontends hosted on a separate subdomain.

## Password handling and recovery

- Passwords use Argon2id with 19 MiB memory, two iterations, and one lane. The API accepts 12–128 characters.
- Password-reset tokens are random 256-bit values; only their SHA-256 hashes are stored in `password_reset_tokens`.
- A reset token is single-use and expires after 30 minutes by default. Successful reset revokes every refresh session and invalidates outstanding reset tokens.
- The reset request response is identical for known and unknown email addresses. A database cooldown and Redis rate limits reduce abuse.
- Reset delivery intent is written transactionally to `outbox_events`. The token is AES-256-GCM encrypted in the outbox payload; it is never persisted there in plaintext. M9 connects the outbox dispatcher to the email provider. Until then, development logs a local reset URL; production does not expose the token.

## Abuse controls

- Redis-backed limits: 10 authentication attempts per IP per 15 minutes; 5 recovery attempts per IP per 15 minutes.
- Per-account reset cooldown: one pending reset request per minute.
- Unknown-user login attempts perform a password-hash operation to reduce account-enumeration timing differences.
- Validation rejects malformed emails and passwords outside the accepted length range.
- Responses never include password hashes, token hashes, raw database errors, or reset tokens.

## Environment

Set independent secrets in every deployed environment. Configure `TRUST_PROXY_HOPS` to the exact number of trusted reverse-proxy hops in front of the API; keep it at `0` for direct local access and never trust arbitrary forwarded headers:

- `AUTH_ACCESS_TOKEN_SECRET`: random secret of at least 32 characters.
- `AUTH_TOKEN_ENCRYPTION_KEY`: base64 encoding of exactly 32 random bytes. This key must be shared with the future outbox email worker.
- `AUTH_ACCESS_TOKEN_TTL_SECONDS`: 60–3600; default 900.
- `AUTH_REFRESH_TOKEN_TTL_DAYS`: 1–90; default 30.
- `AUTH_PASSWORD_RESET_TTL_MINUTES`: 5–120; default 30.

Production startup rejects the development-only secrets and uses Secure cookies. Rotate secrets deliberately: changing the access-token secret invalidates all access tokens; changing the encryption key makes undelivered encrypted reset events unreadable.

## Local verification

1. Start PostgreSQL and Redis with `pnpm infra:up`.
2. Apply migrations with `pnpm --filter @workshopos/api db:deploy`.
3. Ensure the root `.env` includes the local settings from `.env.example`, especially `NODE_ENV=development`, `CORS_ORIGIN=http://localhost:3000`, and `TRUST_PROXY_HOPS=0`. Development auth secrets have safe local defaults.
4. Run `pnpm --filter @workshopos/api test`. The auth integration suite writes isolated test users and cleans them up.
5. Run the full root checks before proposing a merge.

Do not use development secrets or the development reset-link log in any shared or production environment.
