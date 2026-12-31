FROM node:26-bookworm-slim AS build

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
WORKDIR /app

ENV DATABASE_URL="postgresql://workshopos:build-only@localhost:5432/workshopos?schema=public"

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@12.30.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @workshopos/contracts build && pnpm --filter @workshopos/api build

FROM build AS migrate
CMD ["pnpm", "--filter", "@workshopos/api", "db:deploy"]

FROM build AS runtime
ENV DATABASE_URL=
RUN pnpm install --prod --frozen-lockfile
RUN chown -R node:node /app

ENV NODE_ENV=production
EXPOSE 4000
USER node

CMD ["node", "apps/api/dist/index.js"]
