# ADR-004: Organization-Scoped Multi-Tenancy

- Status: Accepted
- Date: 2026-12-22

## Context

One platform hosts independent organizations. A user may belong to several organizations with different roles, while customers book across organizations using one global account.

## Decision

Use shared application tables with explicit organization ownership and membership-based authorization. Organization context is derived from authenticated identity and verified membership. Repository queries and relationships enforce tenant scope; composite constraints are used where practical.

## Consequences

No per-tenant database provisioning in the initial releases. Cross-tenant access is a release-blocking security defect. Tenant isolation requires read and write integration tests. Platform-admin permissions remain separate.
