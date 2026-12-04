CREATE TABLE "unimovil"."user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"preferred_modes" text[] DEFAULT ARRAY['walking', 'transit']::text[] NOT NULL,
	"mobility_priority" text DEFAULT 'fastest' NOT NULL,
	"notify_favorites" boolean DEFAULT true NOT NULL,
	"notify_own_incidents" boolean DEFAULT true NOT NULL,
	"notify_general_alerts" boolean DEFAULT false NOT NULL,
	"quiet_hours_enabled" boolean DEFAULT false NOT NULL,
	"quiet_hours_start" text DEFAULT '22:00',
	"quiet_hours_end" text DEFAULT '08:00',
	"language" text DEFAULT 'es' NOT NULL,
	"distance_unit" text DEFAULT 'metric' NOT NULL,
	"time_format" text DEFAULT '24h' NOT NULL,
	"save_recent_history" boolean DEFAULT true NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "unimovil"."user_preferences"
	ADD CONSTRAINT "user_preferences_user_id_users_id_fk"
	FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "unimovil"."user_preferences"
	ADD CONSTRAINT "user_preferences_preferred_modes_check" CHECK (
		cardinality("preferred_modes") BETWEEN 1 AND 2
		AND "preferred_modes" <@ ARRAY['walking', 'transit']::text[]
	),
	ADD CONSTRAINT "user_preferences_mobility_priority_check" CHECK (
		"mobility_priority" IN ('fastest', 'accessible', 'fewest_transfers')
	),
	ADD CONSTRAINT "user_preferences_quiet_hours_start_check" CHECK (
		"quiet_hours_start" IS NULL OR "quiet_hours_start" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
	),
	ADD CONSTRAINT "user_preferences_quiet_hours_end_check" CHECK (
		"quiet_hours_end" IS NULL OR "quiet_hours_end" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
	),
	ADD CONSTRAINT "user_preferences_quiet_hours_enabled_check" CHECK (
		NOT "quiet_hours_enabled"
		OR ("quiet_hours_start" IS NOT NULL AND "quiet_hours_end" IS NOT NULL AND "quiet_hours_start" <> "quiet_hours_end")
	),
	ADD CONSTRAINT "user_preferences_language_check" CHECK ("language" IN ('es', 'en')),
	ADD CONSTRAINT "user_preferences_distance_unit_check" CHECK ("distance_unit" IN ('metric', 'imperial')),
	ADD CONSTRAINT "user_preferences_time_format_check" CHECK ("time_format" IN ('24h', '12h')),
	ADD CONSTRAINT "user_preferences_revision_check" CHECK ("revision" >= 1);
--> statement-breakpoint
CREATE TABLE "unimovil"."saved_routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"origin_kind" text NOT NULL,
	"origin_ref" text,
	"origin_label" text NOT NULL,
	"origin_latitude" double precision,
	"origin_longitude" double precision,
	"destination_kind" text NOT NULL,
	"destination_ref" text,
	"destination_label" text NOT NULL,
	"destination_latitude" double precision,
	"destination_longitude" double precision,
	"preferred_mode" text DEFAULT 'walking' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "unimovil"."saved_routes"
	ADD CONSTRAINT "saved_routes_user_id_users_id_fk"
	FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "unimovil"."saved_routes"
	ADD CONSTRAINT "saved_routes_label_check" CHECK (char_length(btrim("label")) BETWEEN 1 AND 80),
	ADD CONSTRAINT "saved_routes_origin_check" CHECK (
		"origin_kind" IN ('place', 'stop', 'coordinates')
		AND char_length(btrim("origin_label")) BETWEEN 1 AND 120
		AND (
			("origin_kind" = 'coordinates' AND "origin_latitude" IS NOT NULL AND "origin_longitude" IS NOT NULL)
			OR ("origin_kind" IN ('place', 'stop') AND "origin_ref" IS NOT NULL AND char_length(btrim("origin_ref")) BETWEEN 1 AND 160)
		)
	),
	ADD CONSTRAINT "saved_routes_destination_check" CHECK (
		"destination_kind" IN ('place', 'stop', 'coordinates')
		AND char_length(btrim("destination_label")) BETWEEN 1 AND 120
		AND (
			("destination_kind" = 'coordinates' AND "destination_latitude" IS NOT NULL AND "destination_longitude" IS NOT NULL)
			OR ("destination_kind" IN ('place', 'stop') AND "destination_ref" IS NOT NULL AND char_length(btrim("destination_ref")) BETWEEN 1 AND 160)
		)
	),
	ADD CONSTRAINT "saved_routes_mode_check" CHECK ("preferred_mode" IN ('walking', 'transit')),
	ADD CONSTRAINT "saved_routes_revision_check" CHECK ("revision" >= 1);
--> statement-breakpoint
CREATE INDEX "saved_routes_owner_updated_idx"
	ON "unimovil"."saved_routes" USING btree ("user_id", "updated_at", "id");
--> statement-breakpoint
CREATE TABLE "unimovil"."recent_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"entry_type" text NOT NULL,
	"query_text" text,
	"origin_kind" text,
	"origin_ref" text,
	"origin_label" text,
	"origin_latitude" double precision,
	"origin_longitude" double precision,
	"destination_kind" text,
	"destination_ref" text,
	"destination_label" text,
	"destination_latitude" double precision,
	"destination_longitude" double precision,
	"preferred_mode" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "unimovil"."recent_history"
	ADD CONSTRAINT "recent_history_user_id_users_id_fk"
	FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "unimovil"."recent_history"
	ADD CONSTRAINT "recent_history_entry_check" CHECK (
		(
			"entry_type" = 'search'
			AND "query_text" IS NOT NULL
			AND char_length(btrim("query_text")) BETWEEN 2 AND 120
			AND "origin_kind" IS NULL
			AND "destination_kind" IS NULL
		)
		OR (
			"entry_type" = 'route'
			AND "query_text" IS NULL
			AND "origin_kind" IN ('place', 'stop', 'coordinates')
			AND "destination_kind" IN ('place', 'stop', 'coordinates')
			AND "origin_label" IS NOT NULL
			AND "destination_label" IS NOT NULL
			AND "preferred_mode" IN ('walking', 'transit')
		)
	);
--> statement-breakpoint
CREATE INDEX "recent_history_owner_created_idx"
	ON "unimovil"."recent_history" USING btree ("user_id", "created_at", "id");
--> statement-breakpoint
ALTER TABLE "unimovil"."user_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "unimovil"."saved_routes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "unimovil"."recent_history" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "user_preferences_owner_all" ON "unimovil"."user_preferences"
	FOR ALL TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "saved_routes_owner_all" ON "unimovil"."saved_routes"
	FOR ALL TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "recent_history_owner_all" ON "unimovil"."recent_history"
	FOR ALL TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "unimovil"."user_preferences", "unimovil"."saved_routes", "unimovil"."recent_history" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "unimovil"."user_preferences", "unimovil"."saved_routes", "unimovil"."recent_history" TO unimovil_runtime;
