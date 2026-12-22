# ADR-005: Access Tokens and Rotating Refresh Sessions

- Status: Accepted
- Date: 2026-12-22

## Context

The platform needs browser-compatible sessions, revocation, and clear separation between identity and current authorization.

## Decision

Use short-lived signed access tokens and high-entropy refresh tokens stored only as hashes. Rotate refresh tokens on use, revoke on logout, and detect reuse. Use secure HTTP-only cookies for browser refresh flows with CSRF and origin protections.

## Consequences

Authorization checks consult current membership and session state. Refresh-token storage is revocable and auditable. Cookie, CORS, and CSRF settings must be tested in the actual deployment topology.
