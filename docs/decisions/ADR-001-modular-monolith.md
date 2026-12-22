# ADR-001: Modular Monolith

- Status: Accepted
- Date: 2026-12-22

## Context

A small team is building several experiences and domain areas. Independent microservices would add deployment, observability, and distributed-transaction costs before there is a demonstrated need.

## Decision

Use a modular monolith. Web, API, and worker are separately runnable applications in one repository. The API owns domain logic and persistence. Modules have explicit boundaries and exported interfaces.

## Consequences

A shared domain model and transactional database simplify booking integrity. Processes can scale independently. Module dependency rules and tests prevent tight coupling. Split a module only when operational or organizational pressure justifies it.
