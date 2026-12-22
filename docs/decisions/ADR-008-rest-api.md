# ADR-008: Versioned REST API and OpenAPI

- Status: Accepted
- Date: 2026-12-22

## Context

The public web experience and authenticated workspaces require a stable boundary to the domain backend.

## Decision

Expose a JSON REST API under /api/v1. Validate inputs at the boundary, use consistent error codes, document endpoints with OpenAPI, and share only transport contracts—not persistence models—with the frontend.

## Consequences

The API remains the single owner of business logic and database access. Breaking changes are versioned deliberately. Generated or shared clients must be derived from the documented contract.
