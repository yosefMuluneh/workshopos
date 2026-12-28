ALTER TABLE "outbox_events"
  ADD COLUMN "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "locked_at" TIMESTAMPTZ(6),
  ADD COLUMN "failed_at" TIMESTAMPTZ(6);

DROP INDEX "outbox_events_published_at_occurred_at_idx";

CREATE INDEX "outbox_events_delivery_queue_idx"
  ON "outbox_events" ("published_at", "failed_at", "available_at", "occurred_at");

CREATE INDEX "outbox_events_locked_at_idx"
  ON "outbox_events" ("locked_at")
  WHERE "published_at" IS NULL AND "failed_at" IS NULL;
