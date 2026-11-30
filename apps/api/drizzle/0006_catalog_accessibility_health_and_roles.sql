ALTER TABLE "unimovil"."account_roles"
	ADD COLUMN "account_status" text DEFAULT 'active' NOT NULL,
	ADD COLUMN "status_reason" text,
	ADD COLUMN "status_changed_by" uuid,
	ADD COLUMN "status_changed_at" timestamp with time zone,
	ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "unimovil"."account_roles" ADD CONSTRAINT "account_roles_status_changed_by_users_id_fk" FOREIGN KEY ("status_changed_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."account_roles" DROP CONSTRAINT IF EXISTS "account_roles_role_check";--> statement-breakpoint
ALTER TABLE "unimovil"."account_roles"
	ADD CONSTRAINT "account_roles_role_check" CHECK (role IN ('user', 'manager', 'admin')),
	ADD CONSTRAINT "account_roles_status_check" CHECK (account_status IN ('active', 'blocked', 'deactivated')),
	ADD CONSTRAINT "account_roles_status_reason_check" CHECK (
		account_status = 'active'
		OR (status_reason IS NOT NULL AND char_length(btrim(status_reason)) > 0)
	),
	ADD CONSTRAINT "account_roles_revision_check" CHECK (revision >= 1);
--> statement-breakpoint
CREATE POLICY account_roles_runtime_insert ON unimovil.account_roles
	FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY account_roles_runtime_update ON unimovil.account_roles
	FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE ON unimovil.account_roles TO unimovil_runtime;
REVOKE DELETE ON unimovil.account_roles FROM anon, authenticated, unimovil_runtime;
--> statement-breakpoint
CREATE TABLE "unimovil"."catalog_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"icon_key" text,
	"icon_text" text DEFAULT 'P' NOT NULL,
	"display_order" integer DEFAULT 100 NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"has_pending_changes" boolean DEFAULT false NOT NULL,
	"published_snapshot" jsonb,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"published_by" uuid,
	"published_at" timestamp with time zone,
	"deactivated_by" uuid,
	"deactivated_at" timestamp with time zone,
	"deactivation_reason" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"published_revision" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_categories_code_unique" UNIQUE("code"),
	CONSTRAINT "catalog_categories_code_check" CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
	CONSTRAINT "catalog_categories_name_check" CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
	CONSTRAINT "catalog_categories_icon_key_check" CHECK (icon_key IS NULL OR icon_key IN ('building', 'transport', 'parking', 'bicycle', 'service', 'entrance', 'accessibility', 'library', 'health', 'info')),
	CONSTRAINT "catalog_categories_icon_text_check" CHECK (char_length(btrim(icon_text)) BETWEEN 1 AND 3),
	CONSTRAINT "catalog_categories_display_order_check" CHECK (display_order BETWEEN 0 AND 9999),
	CONSTRAINT "catalog_categories_status_check" CHECK (status IN ('draft', 'published', 'deactivated')),
	CONSTRAINT "catalog_categories_published_snapshot_check" CHECK (status <> 'published' OR (published_snapshot IS NOT NULL AND published_revision IS NOT NULL)),
	CONSTRAINT "catalog_categories_deactivated_check" CHECK (
		status <> 'deactivated'
		OR (
			deactivation_reason IS NOT NULL
			AND char_length(btrim(deactivation_reason)) > 0
			AND deactivated_at IS NOT NULL
			AND published_snapshot IS NULL
		)
	),
	CONSTRAINT "catalog_categories_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_categories" ADD CONSTRAINT "catalog_categories_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_categories" ADD CONSTRAINT "catalog_categories_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_categories" ADD CONSTRAINT "catalog_categories_deactivated_by_users_id_fk" FOREIGN KEY ("deactivated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_categories_name_unique_idx" ON "unimovil"."catalog_categories" (lower(btrim("name"))) WHERE "status" <> 'deactivated';--> statement-breakpoint
CREATE INDEX "catalog_categories_order_idx" ON "unimovil"."catalog_categories" USING btree ("status","display_order");--> statement-breakpoint
ALTER TABLE unimovil.catalog_categories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY catalog_categories_runtime_read ON unimovil.catalog_categories FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY catalog_categories_runtime_insert ON unimovil.catalog_categories FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY catalog_categories_runtime_update ON unimovil.catalog_categories FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY catalog_categories_public_read ON unimovil.catalog_categories
	FOR SELECT TO anon, authenticated USING (status = 'published' AND published_snapshot IS NOT NULL);
--> statement-breakpoint
CREATE TABLE "unimovil"."catalog_places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"access_notes" text,
	"location" extensions.geography(Point,4326) NOT NULL,
	"source_name" text NOT NULL,
	"source_reference" text,
	"source_license" text,
	"checked_at" timestamp with time zone NOT NULL,
	"source_expires_at" timestamp with time zone,
	"status" text DEFAULT 'draft' NOT NULL,
	"has_pending_changes" boolean DEFAULT false NOT NULL,
	"published_snapshot" jsonb,
	"sync_error_message" text,
	"last_sync_error_at" timestamp with time zone,
	"published_by" uuid,
	"published_at" timestamp with time zone,
	"deactivated_by" uuid,
	"deactivated_at" timestamp with time zone,
	"deactivation_reason" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"published_revision" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_places_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "catalog_places_name_check" CHECK (char_length(btrim(name)) BETWEEN 2 AND 140),
	CONSTRAINT "catalog_places_source_name_check" CHECK (char_length(btrim(source_name)) BETWEEN 2 AND 120),
	CONSTRAINT "catalog_places_status_check" CHECK (status IN ('draft', 'published', 'deactivated')),
	CONSTRAINT "catalog_places_published_snapshot_check" CHECK (status <> 'published' OR (published_snapshot IS NOT NULL AND published_revision IS NOT NULL)),
	CONSTRAINT "catalog_places_deactivated_check" CHECK (
		status <> 'deactivated'
		OR (
			deactivation_reason IS NOT NULL
			AND char_length(btrim(deactivation_reason)) > 0
			AND deactivated_at IS NOT NULL
			AND published_snapshot IS NULL
		)
	),
	CONSTRAINT "catalog_places_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_places" ADD CONSTRAINT "catalog_places_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "unimovil"."catalog_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_places" ADD CONSTRAINT "catalog_places_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_places" ADD CONSTRAINT "catalog_places_deactivated_by_users_id_fk" FOREIGN KEY ("deactivated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_places_status_category_idx" ON "unimovil"."catalog_places" USING btree ("status","category_id","updated_at");--> statement-breakpoint
CREATE INDEX "catalog_places_checked_at_idx" ON "unimovil"."catalog_places" USING btree ("checked_at");--> statement-breakpoint
CREATE INDEX "catalog_places_location_idx" ON "unimovil"."catalog_places" USING gist ("location");--> statement-breakpoint
ALTER TABLE unimovil.catalog_places ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY catalog_places_runtime_read ON unimovil.catalog_places FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY catalog_places_runtime_insert ON unimovil.catalog_places FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY catalog_places_runtime_update ON unimovil.catalog_places FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY catalog_places_public_read ON unimovil.catalog_places
	FOR SELECT TO anon, authenticated USING (status = 'published' AND published_snapshot IS NOT NULL);
--> statement-breakpoint
CREATE TABLE "unimovil"."accessibility_resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"place_id" uuid,
	"resource_type" text NOT NULL,
	"title" text NOT NULL,
	"affected_scope" text NOT NULL,
	"operational_note" text,
	"location" extensions.geography(Point,4326),
	"certainty_status" text DEFAULT 'unknown' NOT NULL,
	"source_name" text NOT NULL,
	"source_kind" text NOT NULL,
	"evidence_reference" text,
	"source_reference" text,
	"source_license" text,
	"checked_at" timestamp with time zone NOT NULL,
	"source_expires_at" timestamp with time zone,
	"restriction_summary" text,
	"restriction_starts_at" timestamp with time zone,
	"restriction_expires_at" timestamp with time zone,
	"status" text DEFAULT 'draft' NOT NULL,
	"has_pending_changes" boolean DEFAULT false NOT NULL,
	"published_snapshot" jsonb,
	"sync_error_message" text,
	"last_sync_error_at" timestamp with time zone,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"published_by" uuid,
	"published_at" timestamp with time zone,
	"deactivated_by" uuid,
	"deactivated_at" timestamp with time zone,
	"deactivation_reason" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"published_revision" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accessibility_resources_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "accessibility_resources_type_check" CHECK (resource_type IN ('ramp', 'elevator', 'entrance', 'obstacle', 'tactile_paving', 'restroom', 'parking', 'pathway')),
	CONSTRAINT "accessibility_resources_certainty_check" CHECK (certainty_status IN ('confirmed', 'unknown', 'unavailable', 'affected')),
	CONSTRAINT "accessibility_resources_source_kind_check" CHECK (source_kind IN ('internal_review', 'institutional_doc', 'community_osm', 'field_observation')),
	CONSTRAINT "accessibility_resources_confirmed_evidence_check" CHECK (
		certainty_status <> 'confirmed'
		OR (
			source_kind <> 'community_osm'
			AND evidence_reference IS NOT NULL
			AND char_length(btrim(evidence_reference)) > 0
		)
	),
	CONSTRAINT "accessibility_resources_affected_validity_check" CHECK (
		certainty_status <> 'affected'
		OR (
			restriction_summary IS NOT NULL
			AND char_length(btrim(restriction_summary)) > 0
			AND restriction_expires_at IS NOT NULL
			AND (restriction_starts_at IS NULL OR restriction_expires_at > restriction_starts_at)
		)
	),
	CONSTRAINT "accessibility_resources_status_check" CHECK (status IN ('draft', 'published', 'deactivated')),
	CONSTRAINT "accessibility_resources_published_snapshot_check" CHECK (status <> 'published' OR (published_snapshot IS NOT NULL AND published_revision IS NOT NULL)),
	CONSTRAINT "accessibility_resources_deactivated_check" CHECK (
		status <> 'deactivated'
		OR (
			deactivation_reason IS NOT NULL
			AND char_length(btrim(deactivation_reason)) > 0
			AND deactivated_at IS NOT NULL
			AND published_snapshot IS NULL
		)
	),
	CONSTRAINT "accessibility_resources_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."accessibility_resources" ADD CONSTRAINT "accessibility_resources_place_id_fk" FOREIGN KEY ("place_id") REFERENCES "unimovil"."catalog_places"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."accessibility_resources" ADD CONSTRAINT "accessibility_resources_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."accessibility_resources" ADD CONSTRAINT "accessibility_resources_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."accessibility_resources" ADD CONSTRAINT "accessibility_resources_deactivated_by_users_id_fk" FOREIGN KEY ("deactivated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accessibility_resources_status_certainty_idx" ON "unimovil"."accessibility_resources" USING btree ("status","certainty_status","checked_at");--> statement-breakpoint
CREATE INDEX "accessibility_resources_place_idx" ON "unimovil"."accessibility_resources" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "accessibility_resources_location_idx" ON "unimovil"."accessibility_resources" USING gist ("location");--> statement-breakpoint
ALTER TABLE unimovil.accessibility_resources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY accessibility_resources_runtime_read ON unimovil.accessibility_resources FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY accessibility_resources_runtime_insert ON unimovil.accessibility_resources FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY accessibility_resources_runtime_update ON unimovil.accessibility_resources FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY accessibility_resources_public_read ON unimovil.accessibility_resources
	FOR SELECT TO anon, authenticated USING (status = 'published' AND published_snapshot IS NOT NULL);
--> statement-breakpoint
CREATE TABLE "unimovil"."catalog_data_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dataset_key" text NOT NULL,
	"display_name" text NOT NULL,
	"domain" text NOT NULL,
	"source_name" text NOT NULL,
	"acquisition_method" text NOT NULL,
	"license" text,
	"validity_days" integer,
	"last_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_checked_at" timestamp with time zone,
	"sync_status" text DEFAULT 'ok' NOT NULL,
	"last_error_summary" text,
	"last_error_at" timestamp with time zone,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_data_sources_key_unique" UNIQUE("dataset_key"),
	CONSTRAINT "catalog_data_sources_domain_check" CHECK (domain IN ('places', 'accessibility', 'categories')),
	CONSTRAINT "catalog_data_sources_sync_status_check" CHECK (sync_status IN ('ok', 'warning', 'error')),
	CONSTRAINT "catalog_data_sources_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."catalog_data_sources" ADD CONSTRAINT "catalog_data_sources_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE unimovil.catalog_data_sources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY catalog_data_sources_runtime_read ON unimovil.catalog_data_sources FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY catalog_data_sources_runtime_insert ON unimovil.catalog_data_sources FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY catalog_data_sources_runtime_update ON unimovil.catalog_data_sources FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
DROP VIEW IF EXISTS unimovil.public_catalog_categories;
CREATE VIEW unimovil.public_catalog_categories WITH (security_barrier = true, security_invoker = true) AS
SELECT (published_snapshot->>'code') AS code,
       (published_snapshot->>'name') AS name,
       (published_snapshot->>'description') AS description,
       (published_snapshot->>'iconKey') AS icon_key,
       COALESCE(published_snapshot->>'iconText', icon_text) AS icon_text,
       COALESCE((published_snapshot->>'displayOrder')::integer, display_order) AS display_order,
       updated_at
FROM unimovil.catalog_categories
WHERE status = 'published' AND published_snapshot IS NOT NULL;
--> statement-breakpoint
DROP VIEW IF EXISTS unimovil.public_catalog_places;
CREATE VIEW unimovil.public_catalog_places WITH (security_barrier = true, security_invoker = true) AS
SELECT (published_snapshot->>'publicId') AS public_id,
       (published_snapshot->>'categoryCode') AS category_code,
       (published_snapshot->>'categoryName') AS category_name,
       (published_snapshot->>'name') AS name,
       (published_snapshot->>'description') AS description,
       COALESCE(published_snapshot->'aliases', '[]'::jsonb) AS aliases,
       (published_snapshot->>'accessNotes') AS access_notes,
       (published_snapshot->'coordinates'->>'latitude')::double precision AS latitude,
       (published_snapshot->'coordinates'->>'longitude')::double precision AS longitude,
       (published_snapshot->>'sourceName') AS source_name,
       (published_snapshot->>'sourceReference') AS source_reference,
       (published_snapshot->>'sourceLicense') AS source_license,
       ((published_snapshot->>'checkedAt')::timestamptz) AS checked_at,
       LEAST(
         ((published_snapshot->>'checkedAt')::timestamptz) + interval '365 days',
         COALESCE(NULLIF(published_snapshot->>'sourceExpiresAt', '')::timestamptz, 'infinity'::timestamptz)
       ) AS review_due_at,
       (
         now() >= LEAST(
           ((published_snapshot->>'checkedAt')::timestamptz) + interval '365 days',
           COALESCE(NULLIF(published_snapshot->>'sourceExpiresAt', '')::timestamptz, 'infinity'::timestamptz)
         )
       ) AS is_outdated,
       updated_at
FROM unimovil.catalog_places
WHERE status = 'published' AND published_snapshot IS NOT NULL;
--> statement-breakpoint
DROP VIEW IF EXISTS unimovil.public_accessibility_resources;
CREATE VIEW unimovil.public_accessibility_resources WITH (security_barrier = true, security_invoker = true) AS
WITH evaluated AS (
  SELECT published_snapshot,
         updated_at,
         LEAST(
           ((published_snapshot->>'checkedAt')::timestamptz) + interval '90 days',
           COALESCE(NULLIF(published_snapshot->>'sourceExpiresAt', '')::timestamptz, 'infinity'::timestamptz),
           CASE
             WHEN (published_snapshot->>'certaintyStatus') = 'affected'
               THEN COALESCE(NULLIF(published_snapshot->>'restrictionExpiresAt', '')::timestamptz, 'infinity'::timestamptz)
             ELSE 'infinity'::timestamptz
           END
         ) AS review_due_at
  FROM unimovil.accessibility_resources
  WHERE status = 'published' AND published_snapshot IS NOT NULL
)
SELECT (published_snapshot->>'publicId') AS public_id,
       (published_snapshot->>'placePublicId') AS place_public_id,
       (published_snapshot->>'placeName') AS place_name,
       (published_snapshot->>'resourceType') AS resource_type,
       (published_snapshot->>'title') AS title,
       (published_snapshot->>'affectedScope') AS affected_scope,
       (published_snapshot->>'operationalNote') AS operational_note,
       CASE
         WHEN jsonb_typeof(published_snapshot->'coordinates') <> 'object' THEN NULL
         ELSE (published_snapshot->'coordinates'->>'latitude')::double precision
       END AS latitude,
       CASE
         WHEN jsonb_typeof(published_snapshot->'coordinates') <> 'object' THEN NULL
         ELSE (published_snapshot->'coordinates'->>'longitude')::double precision
       END AS longitude,
       CASE
         WHEN now() >= review_due_at THEN 'unknown'
         ELSE (published_snapshot->>'certaintyStatus')
       END AS certainty_status,
       (
         now() < review_due_at
         AND (published_snapshot->>'certaintyStatus') = 'confirmed'
       ) AS is_verified_accessible,
       (published_snapshot->>'sourceName') AS source_name,
       (published_snapshot->>'sourceKind') AS source_kind,
       (published_snapshot->>'sourceReference') AS source_reference,
       (published_snapshot->>'sourceLicense') AS source_license,
       ((published_snapshot->>'checkedAt')::timestamptz) AS checked_at,
       review_due_at,
       (now() >= review_due_at) AS is_outdated,
       (published_snapshot->>'restrictionSummary') AS restriction_summary,
       NULLIF(published_snapshot->>'restrictionStartsAt', '')::timestamptz AS restriction_starts_at,
       NULLIF(published_snapshot->>'restrictionExpiresAt', '')::timestamptz AS restriction_expires_at,
       updated_at
FROM evaluated;
--> statement-breakpoint
GRANT SELECT ON unimovil.public_catalog_categories, unimovil.public_catalog_places, unimovil.public_accessibility_resources TO anon, authenticated, unimovil_runtime;
GRANT SELECT ON unimovil.catalog_categories, unimovil.catalog_places, unimovil.accessibility_resources TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON unimovil.catalog_categories, unimovil.catalog_places, unimovil.accessibility_resources, unimovil.catalog_data_sources TO unimovil_runtime;
REVOKE DELETE ON unimovil.catalog_categories, unimovil.catalog_places, unimovil.accessibility_resources, unimovil.catalog_data_sources FROM anon, authenticated, unimovil_runtime;
--> statement-breakpoint
ALTER TABLE unimovil.incident_audit_events
	DROP CONSTRAINT IF EXISTS incident_audit_action_check,
	DROP CONSTRAINT IF EXISTS incident_audit_entity_type_check;
--> statement-breakpoint
ALTER TABLE unimovil.incident_audit_events
	ADD CONSTRAINT incident_audit_action_check CHECK (
		action IN (
			'update_incident',
			'transition_incident',
			'publish_incident',
			'unpublish_incident',
			'access_evidence',
			'create_notice',
			'update_notice',
			'publish_notice',
			'withdraw_notice',
			'create_category',
			'update_category',
			'publish_category',
			'deactivate_category',
			'create_place',
			'update_place',
			'publish_place',
			'deactivate_place',
			'create_accessibility_resource',
			'update_accessibility_resource',
			'publish_accessibility_resource',
			'deactivate_accessibility_resource',
			'update_data_source_health',
			'update_account_role',
			'update_account_status',
			'access_denied'
		)
	),
	ADD CONSTRAINT incident_audit_entity_type_check CHECK (
		entity_type IN (
			'incident',
			'incident_attachment',
			'notice',
			'catalog_category',
			'catalog_place',
			'accessibility_resource',
			'data_source',
			'account',
			'audit_log'
		)
	);
