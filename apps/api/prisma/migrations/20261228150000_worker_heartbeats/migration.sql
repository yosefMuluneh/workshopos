CREATE TABLE "worker_heartbeats" (
  "worker_id" VARCHAR(160) NOT NULL,
  "status" VARCHAR(16) NOT NULL DEFAULT 'RUNNING',
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "worker_heartbeats_pkey" PRIMARY KEY ("worker_id")
);

CREATE INDEX "worker_heartbeats_status_last_seen_at_idx"
  ON "worker_heartbeats" ("status", "last_seen_at");
