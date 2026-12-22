# ADR-002: pnpm Workspace Monorepo

- Status: Accepted
- Date: 2026-12-22

## Context

Web, API, worker, and shared contracts evolve together and need consistent tooling and dependency versions.

## Decision

Use one Git repository with pnpm workspaces. Deployable applications live in apps/ and shared packages in packages/. Pin pnpm in the root manifest and commit the lockfile.

## Consequences

Cross-application changes can be reviewed atomically. Shared contracts avoid duplicated API shapes. Workspace boundaries must be respected; shared packages should not become a dumping ground.
