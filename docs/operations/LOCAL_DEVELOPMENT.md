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
```

The Compose stack starts PostgreSQL and Redis with health checks and named persistent volumes. Both ports bind to loopback only. The credentials in `.env.example` are for local development and must not be reused in shared or production environments.

## Run the applications

Use separate terminals from the repository root:

```bash
pnpm dev:api
pnpm dev:web
pnpm dev:worker
```

- Web: http://localhost:3000
- API scaffold: http://localhost:4000
- PostgreSQL: localhost:5432
- Redis: localhost:6379

The API validates its required environment variables at startup. The worker currently validates its Redis configuration and provides an entry-point scaffold; queue processors are added in the background-processing milestone.

## Verification

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

The test command is intentionally a no-op until the API and web test harnesses are introduced. Do not treat that as meaningful test coverage.

## Stop local infrastructure

```bash
docker compose down
```

To also delete the local database and Redis data, use `docker compose down --volumes`. This is destructive.
