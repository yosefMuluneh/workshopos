# ADR-010: Authentication Runtime and Recovery Delivery

- Status: Accepted
- Date: 2026-12-22

## Context

M3 needs browser-compatible sessions with immediate revocation, replay detection, password recovery, and controls against credential abuse. The database foundation already includes refresh-session, password-reset-token, audit-log, and outbox tables.

## Decisions

- Use Argon2id for passwords and high-entropy opaque refresh/reset tokens.
- Persist only SHA-256 token hashes. Access JWTs are short-lived and include the backing refresh-session ID; the API checks that session on every authenticated request.
- Rotate refresh tokens transactionally. Reuse of a revoked token is treated as compromise and revokes that device's session family.
- Use HTTP-only, Secure-in-production, SameSite=Lax refresh cookies scoped to the auth routes. Protect cookie mutations with exact Origin validation and double-submit CSRF tokens.
- Rate-limit authentication and recovery endpoints using Redis. Apply a per-account cooldown to reset requests and keep recovery responses indistinguishable for known and unknown addresses.
- Persist password-reset delivery intent in the transactional outbox. Encrypt the raw reset token with AES-256-GCM in the outbox payload; persist only its hash in the reset-token table.
- Keep email delivery in the worker milestone (M9); development may log a local reset URL, but production never returns or logs raw reset tokens.

## Consequences

Authentication can be revoked immediately and refresh-token reuse is detectable. The email worker must share the configured token-encryption key and decrypt only the specific password-reset event it is processing. Secret rotation and outbox retention require an operational procedure.
