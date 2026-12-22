# Local Development

## Requirements

- Node.js 26 (the repository pins this major in `.nvmrc`).
- pnpm 12.30.1.
- Docker Engine and the Docker Compose plugin.

## First-time setup

```bash
cp .env.example .env
pnpm install
docker compose up -d
pnpm --filter @workshopos/api db:generate
pnpm --filter @workshopos/api exec prisma migrate dev
pnpm --filter @workshopos/api db:seed
```

The Compose stack starts PostgreSQL and Redis with health checks and named persistent volumes. Both ports bind to loopback only. The credentials in `.env.example` are for local development and must not be reused in shared or production environments.

See [Database Runbook](DATABASE_RUNBOOK.md) for migration, seed, and data-safety procedures.

## Run the applications

Use separate terminals from the repository root:

```bash
pnpm dev:api
pnpm dev:web
pnpm dev:worker
```

- Web: http://localhost:3000
- API: http://localhost:4000
- API liveness: http://localhost:4000/health/live
- API readiness: http://localhost:4000/health/ready
- PostgreSQL: localhost:5432
- Redis: localhost:6379

The readiness endpoint verifies a live PostgreSQL query. It returns HTTP 503 when the database is unavailable.

## Verification

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

## Stop local infrastructure

```bash
docker compose down
```

To also delete the local database and Redis data, use `docker compose down --volumes`. This is destructive.
