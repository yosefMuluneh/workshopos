# Production deployment and recovery

WorkshopOS production runs as four application services plus PostgreSQL and Redis:

- **web** — Next.js customer-facing application.
- **api** — Express API, authentication, organization operations, reservations, and platform administration.
- **worker** — PostgreSQL outbox delivery worker.
- **migrate** — one-shot Prisma migration runner.
- **postgres / redis** — private data services on the Compose network.

Only the web and API ports are published, bound to loopback for a host reverse proxy. PostgreSQL and Redis are never published to the host network.

## Prerequisites

- Docker Engine and Docker Compose v2.
- A host reverse proxy with a valid TLS certificate.
- A public application origin such as `https://workshops.example.com`.
- A verified Resend sender and API key.
- Persistent storage for PostgreSQL and Redis volumes.
- A backup destination outside the application host.

## Production environment

Create `.env.production` in the repository root. It is ignored by Git and must be provisioned through the deployment secret manager. Do not commit it or paste real values into tickets.

Required settings:

```dotenv
NODE_ENV=production
POSTGRES_USER=workshopos
POSTGRES_PASSWORD=<URL-safe-random-secret>
POSTGRES_DB=workshopos
DATABASE_URL=postgresql://workshopos:<URL-safe-random-secret>@postgres:5432/workshopos?schema=public

REDIS_PASSWORD=<URL-safe-random-secret>
REDIS_URL=redis://:<URL-safe-random-secret>@redis:6379

CORS_ORIGIN=https://workshops.example.com
AUTH_COOKIE_SECURE=true
APP_BASE_URL=https://workshops.example.com
TRUST_PROXY_HOPS=1
AUTH_ACCESS_TOKEN_SECRET=<32-byte-base64url-secret>
AUTH_TOKEN_ENCRYPTION_KEY=<32-byte-base64-secret>
AUTH_ACCESS_TOKEN_TTL_SECONDS=900
AUTH_REFRESH_TOKEN_TTL_DAYS=30
AUTH_PASSWORD_RESET_TTL_MINUTES=30
WORKER_HEARTBEAT_MAX_AGE_SECONDS=120

EMAIL_PROVIDER=resend
EMAIL_API_KEY=<resend-api-key>
EMAIL_FROM=WorkshopOS <notifications@your-verified-domain.example>
WORKER_POLL_INTERVAL_MS=2000
WORKER_BATCH_SIZE=20
WORKER_MAX_ATTEMPTS=8

API_HOST_PORT=4000
WEB_HOST_PORT=3000
```

Generate independent secrets. For example:

```bash
openssl rand -hex 32
openssl rand -base64url 32
openssl rand -base64 32
```

Use URL-safe hexadecimal values for database and Redis passwords, or percent-encode reserved characters in connection URLs. The access-token secret must decode to exactly 32 bytes as canonical Base64URL. The token-encryption key must decode to exactly 32 bytes as canonical Base64. Use the same encryption key for API and worker.

Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies in front of the API. Do not set it to an arbitrary large value. `CORS_ORIGIN` and `APP_BASE_URL` must match the public HTTPS origin. The web container also needs `CORS_ORIGIN` for its same-origin authentication proxy.

## Deploy

1. Pull the reviewed release revision.
2. Verify `.env.production` is present and has restricted file permissions.
3. Back up PostgreSQL before applying migrations.
4. Build and start the production stack:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
```

Compose waits for PostgreSQL and Redis health, runs the one-shot migration service, starts the worker, then starts the API and web application. The API readiness check requires PostgreSQL, Redis, and a fresh running-worker heartbeat. The web process may start once the API container has started; the deployment smoke check and reverse-proxy health monitoring must verify API readiness separately.

Inspect service state and logs:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml ps
docker compose --env-file .env.production -f docker-compose.production.yml logs --tail=200 api worker migrate
```

API and worker application logs are newline-delimited JSON. API request-completion entries include the request ID, method, path (without query string), status code, and duration. Worker entries include event IDs and delivery state, but intentionally omit recipient addresses, message content, tokens, and raw provider response bodies. Keep log access restricted and apply retention appropriate to operational metadata; do not add request headers, cookies, authorization values, or bodies to log pipelines.

Configure the host reverse proxy to forward the public HTTPS origin to `127.0.0.1:3000`. Keep TLS termination and redirects at the trusted proxy. The API is available on loopback at `127.0.0.1:4000` for operational access; do not expose PostgreSQL or Redis.

Verify:

- `GET /health/live` returns 200 when the API process is running.
- `GET /health/ready` returns 200 only when PostgreSQL, Redis, and a fresh worker heartbeat are available. Dependency checks run concurrently and are individually bounded by a two-second timeout; a hung dependency returns 503 instead of leaving readiness requests open indefinitely.
- The web root returns 200 through the public HTTPS origin.
- The worker logs show the configured Resend provider and a running instance ID.
- A test invitation or password-reset event is delivered to a controlled test account before opening registrations.

## Database backup and restore

Create a compressed logical backup before each production migration:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "workshopos-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Store backups encrypted and off-host. Define and test retention and restore objectives before production launch.

Restore into a separate or deliberately selected database after verifying the backup:

```bash
cat workshopos-backup.dump | docker compose --env-file .env.production -f docker-compose.production.yml exec -T postgres \
  sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner'
```

A restore is destructive to the target database. Confirm the target and obtain the required operational approval before running it.

## Rollback and incident response

- Prefer rolling the application image back while keeping forward-compatible database migrations.
- Do not assume Prisma migrations can be safely reversed. Restore a verified backup only under the approved recovery procedure.
- If API readiness is failing, inspect the database, Redis, and worker heartbeat checks independently.
- If worker delivery is failing, inspect pending and failed outbox rows using the queries in [BACKGROUND_WORKER.md](./BACKGROUND_WORKER.md). Correct the cause before requeueing.
- If an account is compromised, suspend it through platform administration; this revokes refresh sessions and invalidates password-reset tokens.
- Rotate access-token and encryption secrets with a planned coordinated rollout. Encryption-key rotation requires handling outstanding encrypted outbox payloads before old keys are retired.

## Platform administrator bootstrap

Register the intended operator account, then provision its separate platform grant using the controlled CLI described in [PLATFORM_ADMINISTRATION.md](./PLATFORM_ADMINISTRATION.md). Do not add a public API route for granting platform administrator access.
