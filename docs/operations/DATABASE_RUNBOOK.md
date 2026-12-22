# Database Development Runbook

## First setup

1. Copy the example environment file: `cp .env.example .env`.
2. Start infrastructure: `docker compose up -d postgres redis`.
3. Install dependencies: `pnpm install`.
4. Generate the Prisma Client: `pnpm --filter @workshopos/api db:generate`.
5. Apply local migrations: `pnpm --filter @workshopos/api db:migrate -- --name initial_core_schema` only when creating a new migration. The committed initial migration is applied with `pnpm --filter @workshopos/api exec prisma migrate dev`.
6. Seed development data: `pnpm --filter @workshopos/api db:seed`.

## Everyday commands

- `pnpm --filter @workshopos/api db:generate`: regenerate the typed client after schema changes.
- `pnpm --filter @workshopos/api exec prisma migrate dev --name <migration_name>`: create and apply a new local development migration.
- `pnpm --filter @workshopos/api db:deploy`: apply committed migrations without creating new ones.
- `pnpm --filter @workshopos/api db:seed`: idempotently upsert sample data.
- `pnpm --filter @workshopos/api db:studio`: open Prisma Studio.
- `docker compose ps`: inspect database/cache health.
- `docker compose logs postgres`: inspect PostgreSQL startup/runtime logs.

## Safety rules

- Never point a local reset or development migration command at production.
- Never commit `.env`, credentials, or generated Prisma Client output.
- Do not run `prisma migrate reset` unless the target is a disposable local database and data loss is explicitly intended.
- Do not edit a migration that has been applied or shared; add a new migration.
- Production migration execution belongs in the deployment release phase using `migrate deploy`.
