CREATE TABLE "unimovil"."transit_import_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_name" text DEFAULT 'EMT Madrid' NOT NULL,
	"source_url" text DEFAULT 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid' NOT NULL,
	"license" text DEFAULT 'Open Data Commons Attribution License' NOT NULL,
	"file_name" text NOT NULL,
	"archive_sha256" text NOT NULL,
	"status" text NOT NULL,
	"provider_updated_at" timestamp with time zone,
	"declared_service_start" date,
	"declared_service_end" date,
	"validity_state" text NOT NULL,
	"blocking_count" integer DEFAULT 0 NOT NULL,
	"warning_count" integer DEFAULT 0 NOT NULL,
	"issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"diff_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"staged_payload" jsonb,
	"created_by" uuid,
	"applied_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "transit_import_runs_status_check" CHECK (status IN ('preview_ready', 'preview_blocked', 'applied', 'failed', 'superseded', 'noop_idempotent')),
	CONSTRAINT "transit_import_runs_validity_check" CHECK (validity_state IN ('valid', 'outdated', 'unknown')),
	CONSTRAINT "transit_import_runs_sha256_check" CHECK (archive_sha256 ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "transit_import_runs_counts_check" CHECK (blocking_count >= 0 AND warning_count >= 0 AND revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."transit_import_runs" ADD CONSTRAINT "transit_import_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."transit_import_runs" ADD CONSTRAINT "transit_import_runs_applied_by_users_id_fk" FOREIGN KEY ("applied_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transit_import_runs_created_at_idx" ON "unimovil"."transit_import_runs" USING btree ("created_at" DESC);
CREATE INDEX "transit_import_runs_sha256_status_idx" ON "unimovil"."transit_import_runs" USING btree ("archive_sha256", "status");
ALTER TABLE unimovil.transit_import_runs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY transit_import_runs_runtime_read ON unimovil.transit_import_runs FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY transit_import_runs_runtime_insert ON unimovil.transit_import_runs FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY transit_import_runs_runtime_update ON unimovil.transit_import_runs FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE TABLE "unimovil"."transit_active_snapshot" (
	"singleton_key" text DEFAULT 'emt_gtfs' PRIMARY KEY NOT NULL,
	"active_import_run_id" uuid,
	"archive_sha256" text,
	"source_name" text DEFAULT 'EMT Madrid' NOT NULL,
	"source_url" text DEFAULT 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid' NOT NULL,
	"license" text DEFAULT 'Open Data Commons Attribution License' NOT NULL,
	"license_url" text DEFAULT 'https://opendatacommons.org/licenses/by/1-0/' NOT NULL,
	"provider_updated_at" timestamp with time zone,
	"last_imported_at" timestamp with time zone,
	"last_checked_at" timestamp with time zone,
	"declared_service_start" date,
	"declared_service_end" date,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transit_active_snapshot_singleton_check" CHECK (singleton_key = 'emt_gtfs'),
	CONSTRAINT "transit_active_snapshot_sha256_check" CHECK (archive_sha256 IS NULL OR archive_sha256 ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "transit_active_snapshot_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."transit_active_snapshot" ADD CONSTRAINT "transit_active_snapshot_run_id_fk" FOREIGN KEY ("active_import_run_id") REFERENCES "unimovil"."transit_import_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE unimovil.transit_active_snapshot ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY transit_active_snapshot_runtime_read ON unimovil.transit_active_snapshot FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY transit_active_snapshot_runtime_insert ON unimovil.transit_active_snapshot FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY transit_active_snapshot_runtime_update ON unimovil.transit_active_snapshot FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE TABLE "unimovil"."transit_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_kind" text NOT NULL,
	"external_stop_id" text NOT NULL,
	"name" text NOT NULL,
	"reference" text NOT NULL,
	"location" extensions.geography(Point,4326) NOT NULL,
	"source_url" text,
	"manual_quality_status" text,
	"local_deactivated" boolean DEFAULT false NOT NULL,
	"local_deactivation_reason" text,
	"local_deactivated_by" uuid,
	"local_deactivated_at" timestamp with time zone,
	"source_missing_in_latest_snapshot" boolean DEFAULT false NOT NULL,
	"last_snapshot_run_id" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transit_stops_source_external_unique" UNIQUE("source_kind", "external_stop_id"),
	CONSTRAINT "transit_stops_source_kind_check" CHECK (source_kind IN ('manual', 'gtfs_emt')),
	CONSTRAINT "transit_stops_name_check" CHECK (char_length(btrim(name)) BETWEEN 2 AND 140),
	CONSTRAINT "transit_stops_reference_check" CHECK (char_length(btrim(reference)) BETWEEN 1 AND 32),
	CONSTRAINT "transit_stops_manual_quality_check" CHECK (
		(source_kind = 'manual' AND manual_quality_status IN ('provisional', 'confirmed'))
		OR (source_kind = 'gtfs_emt' AND manual_quality_status IS NULL)
	),
	CONSTRAINT "transit_stops_local_deactivated_check" CHECK (
		local_deactivated = false
		OR (
			local_deactivation_reason IS NOT NULL
			AND char_length(btrim(local_deactivation_reason)) >= 3
			AND local_deactivated_at IS NOT NULL
		)
	),
	CONSTRAINT "transit_stops_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."transit_stops" ADD CONSTRAINT "transit_stops_deactivated_by_users_id_fk" FOREIGN KEY ("local_deactivated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."transit_stops" ADD CONSTRAINT "transit_stops_run_id_fk" FOREIGN KEY ("last_snapshot_run_id") REFERENCES "unimovil"."transit_import_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transit_stops_location_idx" ON "unimovil"."transit_stops" USING gist ("location");
CREATE INDEX "transit_stops_active_idx" ON "unimovil"."transit_stops" USING btree ("source_kind", "local_deactivated", "source_missing_in_latest_snapshot");
ALTER TABLE unimovil.transit_stops ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY transit_stops_runtime_read ON unimovil.transit_stops FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY transit_stops_runtime_insert ON unimovil.transit_stops FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY transit_stops_runtime_update ON unimovil.transit_stops FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY transit_stops_public_read ON unimovil.transit_stops
	FOR SELECT TO anon, authenticated USING (local_deactivated = false AND source_missing_in_latest_snapshot = false);
--> statement-breakpoint
CREATE TABLE "unimovil"."transit_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_kind" text NOT NULL,
	"external_line_id" text NOT NULL,
	"reference" text NOT NULL,
	"name" text NOT NULL,
	"color" text DEFAULT '#163C6B' NOT NULL,
	"text_color" text DEFAULT '#FFFFFF' NOT NULL,
	"source_url" text,
	"patterns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"services" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"service_exceptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"manual_quality_status" text,
	"local_deactivated" boolean DEFAULT false NOT NULL,
	"local_deactivation_reason" text,
	"local_deactivated_by" uuid,
	"local_deactivated_at" timestamp with time zone,
	"source_missing_in_latest_snapshot" boolean DEFAULT false NOT NULL,
	"last_snapshot_run_id" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transit_lines_source_external_unique" UNIQUE("source_kind", "external_line_id"),
	CONSTRAINT "transit_lines_source_kind_check" CHECK (source_kind IN ('manual', 'gtfs_emt')),
	CONSTRAINT "transit_lines_reference_check" CHECK (char_length(btrim(reference)) BETWEEN 1 AND 32),
	CONSTRAINT "transit_lines_name_check" CHECK (char_length(btrim(name)) BETWEEN 2 AND 140),
	CONSTRAINT "transit_lines_color_check" CHECK (color ~ '^#[0-9A-Fa-f]{6}$' AND text_color ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "transit_lines_manual_quality_check" CHECK (
		(source_kind = 'manual' AND manual_quality_status IN ('provisional', 'confirmed'))
		OR (source_kind = 'gtfs_emt' AND manual_quality_status IS NULL)
	),
	CONSTRAINT "transit_lines_local_deactivated_check" CHECK (
		local_deactivated = false
		OR (
			local_deactivation_reason IS NOT NULL
			AND char_length(btrim(local_deactivation_reason)) >= 3
			AND local_deactivated_at IS NOT NULL
		)
	),
	CONSTRAINT "transit_lines_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."transit_lines" ADD CONSTRAINT "transit_lines_deactivated_by_users_id_fk" FOREIGN KEY ("local_deactivated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."transit_lines" ADD CONSTRAINT "transit_lines_run_id_fk" FOREIGN KEY ("last_snapshot_run_id") REFERENCES "unimovil"."transit_import_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transit_lines_active_idx" ON "unimovil"."transit_lines" USING btree ("source_kind", "local_deactivated", "source_missing_in_latest_snapshot");
ALTER TABLE unimovil.transit_lines ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY transit_lines_runtime_read ON unimovil.transit_lines FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY transit_lines_runtime_insert ON unimovil.transit_lines FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY transit_lines_runtime_update ON unimovil.transit_lines FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY transit_lines_public_read ON unimovil.transit_lines
	FOR SELECT TO anon, authenticated USING (local_deactivated = false AND source_missing_in_latest_snapshot = false);
--> statement-breakpoint
DROP VIEW IF EXISTS unimovil.public_transit_stops;
CREATE VIEW unimovil.public_transit_stops WITH (security_barrier = true, security_invoker = true) AS
SELECT external_stop_id AS id,
       source_kind,
       name,
       reference,
       extensions.ST_Y(location::extensions.geometry) AS latitude,
       extensions.ST_X(location::extensions.geometry) AS longitude,
       source_url,
       manual_quality_status,
       updated_at
FROM unimovil.transit_stops
WHERE local_deactivated = false
  AND source_missing_in_latest_snapshot = false;
--> statement-breakpoint
DROP VIEW IF EXISTS unimovil.public_transit_lines;
CREATE VIEW unimovil.public_transit_lines WITH (security_barrier = true, security_invoker = true) AS
SELECT external_line_id AS id,
       source_kind,
       reference,
       name,
       color,
       text_color,
       source_url,
       patterns,
       services,
       service_exceptions,
       manual_quality_status,
       updated_at
FROM unimovil.transit_lines
WHERE local_deactivated = false
  AND source_missing_in_latest_snapshot = false;
--> statement-breakpoint
GRANT SELECT ON unimovil.public_transit_stops, unimovil.public_transit_lines TO anon, authenticated, unimovil_runtime;
GRANT SELECT ON unimovil.transit_stops, unimovil.transit_lines TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON unimovil.transit_import_runs, unimovil.transit_active_snapshot, unimovil.transit_stops, unimovil.transit_lines TO unimovil_runtime;
REVOKE DELETE ON unimovil.transit_import_runs, unimovil.transit_active_snapshot, unimovil.transit_stops, unimovil.transit_lines FROM anon, authenticated, unimovil_runtime;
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
			'create_transit_stop',
			'update_transit_stop',
			'create_transit_line',
			'update_transit_line',
			'set_transit_local_status',
			'preview_gtfs_import',
			'apply_gtfs_import',
			'fail_gtfs_import',
			'check_transit_source_health',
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
			'transit_stop',
			'transit_line',
			'transit_import',
			'account',
			'audit_log'
		)
	);
