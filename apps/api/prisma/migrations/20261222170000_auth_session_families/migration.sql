ALTER TABLE "refresh_sessions"
  ADD COLUMN "family_id" UUID;

UPDATE "refresh_sessions"
SET "family_id" = "id"
WHERE "family_id" IS NULL;

ALTER TABLE "refresh_sessions"
  ALTER COLUMN "family_id" SET NOT NULL;

CREATE INDEX "refresh_sessions_family_id_revoked_at_expires_at_idx"
  ON "refresh_sessions"("family_id", "revoked_at", "expires_at");
