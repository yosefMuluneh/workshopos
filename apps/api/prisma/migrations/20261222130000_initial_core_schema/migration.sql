CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "platform_admin_status" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "organization_status" AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');
CREATE TYPE "membership_role" AS ENUM ('OWNER', 'ADMIN', 'WORKSHOP_MANAGER', 'STAFF');
CREATE TYPE "membership_status" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "invitation_status" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');
CREATE TYPE "workshop_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "workshop_visibility" AS ENUM ('PUBLIC', 'UNLISTED');
CREATE TYPE "session_status" AS ENUM ('SCHEDULED', 'CANCELLED', 'COMPLETED');
CREATE TYPE "reservation_status" AS ENUM ('CONFIRMED', 'CANCELLED', 'ATTENDED', 'NO_SHOW', 'EXPIRED');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(320) NOT NULL,
  "password_hash" VARCHAR(255) NOT NULL,
  "display_name" VARCHAR(120) NOT NULL,
  "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
  "email_verified_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_status_created_at_idx" ON "users"("status", "created_at");

CREATE TABLE "platform_admin_grants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "status" "platform_admin_status" NOT NULL DEFAULT 'ACTIVE',
  "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_admin_grants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_admin_grants_user_id_key" UNIQUE ("user_id"),
  CONSTRAINT "platform_admin_grants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "platform_admin_grants_status_created_at_idx" ON "platform_admin_grants"("status", "created_at");

CREATE TABLE "organizations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "description" TEXT,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
  "status" "organization_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE INDEX "organizations_status_created_at_idx" ON "organizations"("status", "created_at");

CREATE TABLE "organization_memberships" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "membership_role" NOT NULL,
  "status" "membership_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organization_memberships_organization_id_user_id_key" UNIQUE ("organization_id", "user_id"),
  CONSTRAINT "organization_memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "organization_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "organization_memberships_user_id_status_idx" ON "organization_memberships"("user_id", "status");
CREATE INDEX "organization_memberships_organization_id_role_status_idx" ON "organization_memberships"("organization_id", "role", "status");

CREATE TABLE "organization_invitations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "role" "membership_role" NOT NULL,
  "token_hash" VARCHAR(255) NOT NULL,
  "status" "invitation_status" NOT NULL DEFAULT 'PENDING',
  "invited_by_id" UUID NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "accepted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organization_invitations_token_hash_key" UNIQUE ("token_hash"),
  CONSTRAINT "organization_invitations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "organization_invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "organization_invitations_organization_id_email_status_idx" ON "organization_invitations"("organization_id", "email", "status");
CREATE INDEX "organization_invitations_expires_at_status_idx" ON "organization_invitations"("expires_at", "status");

CREATE TABLE "categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(100) NOT NULL,
  "slug" VARCHAR(100) NOT NULL,
  "description" VARCHAR(500),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

CREATE TABLE "workshops" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "category_id" UUID,
  "slug" VARCHAR(100) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "summary" VARCHAR(500),
  "description" TEXT,
  "status" "workshop_status" NOT NULL DEFAULT 'DRAFT',
  "visibility" "workshop_visibility" NOT NULL DEFAULT 'PUBLIC',
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workshops_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workshops_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "workshops_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "workshops_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "workshops_organization_id_slug_key" ON "workshops"("organization_id", "slug");
CREATE INDEX "workshops_status_visibility_published_at_idx" ON "workshops"("status", "visibility", "published_at");
CREATE INDEX "workshops_organization_id_status_updated_at_idx" ON "workshops"("organization_id", "status", "updated_at");
CREATE INDEX "workshops_category_id_status_idx" ON "workshops"("category_id", "status");

CREATE TABLE "venues" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "address" VARCHAR(500),
  "timezone" VARCHAR(64),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "venues_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "venues_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "venues_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "venues_organization_id_is_active_name_idx" ON "venues"("organization_id", "is_active", "name");

CREATE TABLE "sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "workshop_id" UUID NOT NULL,
  "venue_id" UUID,
  "title" VARCHAR(180),
  "starts_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6) NOT NULL,
  "booking_opens_at" TIMESTAMPTZ(6),
  "booking_closes_at" TIMESTAMPTZ(6),
  "capacity" INTEGER NOT NULL,
  "reserved_count" INTEGER NOT NULL DEFAULT 0,
  "status" "session_status" NOT NULL DEFAULT 'SCHEDULED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sessions_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "sessions_capacity_positive_check" CHECK ("capacity" > 0),
  CONSTRAINT "sessions_reserved_count_range_check" CHECK ("reserved_count" >= 0 AND "reserved_count" <= "capacity"),
  CONSTRAINT "sessions_time_range_check" CHECK ("ends_at" > "starts_at"),
  CONSTRAINT "sessions_booking_window_check" CHECK ("booking_closes_at" IS NULL OR "booking_opens_at" IS NULL OR "booking_closes_at" > "booking_opens_at"),
  CONSTRAINT "sessions_workshop_id_organization_id_fkey" FOREIGN KEY ("workshop_id", "organization_id") REFERENCES "workshops"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sessions_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "sessions_organization_id_status_starts_at_idx" ON "sessions"("organization_id", "status", "starts_at");
CREATE INDEX "sessions_workshop_id_starts_at_idx" ON "sessions"("workshop_id", "starts_at");
CREATE INDEX "sessions_venue_id_starts_at_idx" ON "sessions"("venue_id", "starts_at");

CREATE FUNCTION "workshopos_validate_session_venue_tenant"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."venue_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM "venues"
    WHERE "id" = NEW."venue_id"
      AND "organization_id" = NEW."organization_id"
  ) THEN
    RAISE EXCEPTION 'Session venue must belong to the same organization'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "sessions_validate_venue_tenant"
BEFORE INSERT OR UPDATE OF "venue_id", "organization_id"
ON "sessions"
FOR EACH ROW
EXECUTE FUNCTION "workshopos_validate_session_venue_tenant"();

CREATE FUNCTION "workshopos_validate_venue_tenant_change"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."organization_id" <> OLD."organization_id" AND EXISTS (
    SELECT 1
    FROM "sessions"
    WHERE "venue_id" = OLD."id"
      AND "organization_id" <> NEW."organization_id"
  ) THEN
    RAISE EXCEPTION 'Venue organization cannot change while linked to sessions'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "venues_validate_tenant_change"
BEFORE UPDATE OF "organization_id"
ON "venues"
FOR EACH ROW
EXECUTE FUNCTION "workshopos_validate_venue_tenant_change"();


CREATE TABLE "reservations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reference" VARCHAR(24) NOT NULL,
  "organization_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "status" "reservation_status" NOT NULL DEFAULT 'CONFIRMED',
  "idempotency_key" VARCHAR(128),
  "cancelled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reservations_reference_key" UNIQUE ("reference"),
  CONSTRAINT "reservations_quantity_positive_check" CHECK ("quantity" > 0),
  CONSTRAINT "reservations_session_id_organization_id_fkey" FOREIGN KEY ("session_id", "organization_id") REFERENCES "sessions"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "reservations_user_id_created_at_idx" ON "reservations"("user_id", "created_at");
CREATE INDEX "reservations_session_id_status_idx" ON "reservations"("session_id", "status");
CREATE INDEX "reservations_organization_id_created_at_idx" ON "reservations"("organization_id", "created_at");
CREATE UNIQUE INDEX "reservations_one_active_per_user_session_key" ON "reservations"("user_id", "session_id") WHERE "status" = 'CONFIRMED';
CREATE UNIQUE INDEX "organization_one_active_owner_key" ON "organization_memberships"("organization_id") WHERE "role" = 'OWNER' AND "status" = 'ACTIVE';

CREATE TABLE "refresh_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(255) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "replaced_by_session_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refresh_sessions_token_hash_key" UNIQUE ("token_hash"),
  CONSTRAINT "refresh_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "refresh_sessions_user_id_revoked_at_expires_at_idx" ON "refresh_sessions"("user_id", "revoked_at", "expires_at");
CREATE INDEX "refresh_sessions_expires_at_idx" ON "refresh_sessions"("expires_at");

CREATE TABLE "password_reset_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(255) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "used_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "password_reset_tokens_token_hash_key" UNIQUE ("token_hash"),
  CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "password_reset_tokens_user_id_used_at_expires_at_idx" ON "password_reset_tokens"("user_id", "used_at", "expires_at");

CREATE TABLE "idempotency_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "key" VARCHAR(128) NOT NULL,
  "operation" VARCHAR(100) NOT NULL,
  "request_hash" VARCHAR(128) NOT NULL,
  "response" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "idempotency_records_user_operation_key_key" UNIQUE ("user_id", "operation", "key"),
  CONSTRAINT "idempotency_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"("expires_at");

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID,
  "actor_user_id" UUID,
  "action" VARCHAR(120) NOT NULL,
  "target_type" VARCHAR(100) NOT NULL,
  "target_id" VARCHAR(100),
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");
CREATE INDEX "audit_logs_target_type_target_id_idx" ON "audit_logs"("target_type", "target_id");

CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID,
  "event_type" VARCHAR(160) NOT NULL,
  "aggregate_type" VARCHAR(100) NOT NULL,
  "aggregate_id" VARCHAR(100) NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMPTZ(6),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outbox_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outbox_events_attempts_nonnegative_check" CHECK ("attempts" >= 0)
);
CREATE INDEX "outbox_events_published_at_occurred_at_idx" ON "outbox_events"("published_at", "occurred_at");
CREATE INDEX "outbox_events_organization_id_occurred_at_idx" ON "outbox_events"("organization_id", "occurred_at");
