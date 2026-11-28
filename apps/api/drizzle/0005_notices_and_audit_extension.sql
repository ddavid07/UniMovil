CREATE TABLE "unimovil"."notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"category" text NOT NULL,
	"priority" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"affected_zone" text NOT NULL,
	"place_id" text,
	"transit_line" text,
	"location" extensions.geography(Point,4326),
	"source_name" text NOT NULL,
	"source_reference" text,
	"is_restriction" boolean DEFAULT false NOT NULL,
	"affects_routing" boolean DEFAULT false NOT NULL,
	"route_impact_note" text,
	"starts_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"published_by" uuid,
	"published_at" timestamp with time zone,
	"withdrawn_by" uuid,
	"withdrawn_at" timestamp with time zone,
	"withdrawal_reason" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notices_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "notices_category_check" CHECK (category IN ('closure', 'accessibility', 'transit', 'event', 'maintenance', 'general')),
	CONSTRAINT "notices_priority_check" CHECK (priority IN ('high', 'medium', 'low')),
	CONSTRAINT "notices_status_check" CHECK (status IN ('draft', 'published', 'withdrawn')),
	CONSTRAINT "notices_validity_window_check" CHECK (expires_at IS NULL OR expires_at > starts_at),
	CONSTRAINT "notices_routing_impact_check" CHECK (
		NOT affects_routing OR (
			is_restriction = true
			AND (location IS NOT NULL OR (place_id IS NOT NULL AND char_length(btrim(place_id)) > 0))
			AND route_impact_note IS NOT NULL
			AND char_length(btrim(route_impact_note)) > 0
		)
	),
	CONSTRAINT "notices_withdrawn_reason_check" CHECK (
		status <> 'withdrawn' OR (
			withdrawal_reason IS NOT NULL
			AND char_length(btrim(withdrawal_reason)) > 0
			AND withdrawn_at IS NOT NULL
		)
	),
	CONSTRAINT "notices_revision_check" CHECK (revision >= 1)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."notices" ADD CONSTRAINT "notices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."notices" ADD CONSTRAINT "notices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."notices" ADD CONSTRAINT "notices_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unimovil"."notices" ADD CONSTRAINT "notices_withdrawn_by_users_id_fk" FOREIGN KEY ("withdrawn_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notices_public_active_idx" ON "unimovil"."notices" USING btree ("status","starts_at","expires_at","priority","updated_at");--> statement-breakpoint
CREATE INDEX "notices_admin_queue_idx" ON "unimovil"."notices" USING btree ("status","priority","updated_at");--> statement-breakpoint
CREATE INDEX "notices_location_idx" ON "unimovil"."notices" USING gist ("location");--> statement-breakpoint
ALTER TABLE unimovil.notices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY notices_runtime_read ON unimovil.notices
  FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY notices_runtime_insert ON unimovil.notices
  FOR INSERT TO unimovil_runtime WITH CHECK (true);
CREATE POLICY notices_runtime_update ON unimovil.notices
  FOR UPDATE TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY notices_public_read ON unimovil.notices
  FOR SELECT TO anon, authenticated
  USING (status = 'published' AND starts_at <= now() AND (expires_at IS NULL OR expires_at > now()));
--> statement-breakpoint
DROP VIEW IF EXISTS unimovil.public_notices;
--> statement-breakpoint
CREATE VIEW unimovil.public_notices WITH (security_barrier = true, security_invoker = true) AS
SELECT public_id,
       title,
       summary,
       body,
       category,
       priority,
       affected_zone,
       place_id,
       transit_line,
       CASE
         WHEN location IS NULL THEN NULL
         ELSE round(extensions.ST_Y(location::extensions.geometry)::numeric, 5)::text
       END AS latitude,
       CASE
         WHEN location IS NULL THEN NULL
         ELSE round(extensions.ST_X(location::extensions.geometry)::numeric, 5)::text
       END AS longitude,
       starts_at,
       expires_at,
       updated_at,
       source_name,
       is_restriction,
       affects_routing,
       route_impact_note
FROM unimovil.notices
WHERE status = 'published'
  AND starts_at <= now()
  AND (expires_at IS NULL OR expires_at > now());
--> statement-breakpoint
GRANT SELECT ON unimovil.public_notices TO anon, authenticated, unimovil_runtime;
GRANT SELECT ON unimovil.notices TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON unimovil.notices TO unimovil_runtime;
REVOKE DELETE ON unimovil.notices FROM anon, authenticated, unimovil_runtime;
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
      'access_denied'
    )
  ),
  ADD CONSTRAINT incident_audit_entity_type_check CHECK (
    entity_type IN ('incident', 'incident_attachment', 'notice', 'audit_log')
  );
