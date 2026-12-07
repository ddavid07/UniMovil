CREATE TABLE "unimovil"."notification_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"installation_id" text NOT NULL,
	"platform" text NOT NULL,
	"permission_status" text NOT NULL,
	"token_sha256" text,
	"token_hint" text,
	"label" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_devices_user_installation_unique" UNIQUE("user_id", "installation_id")
);
--> statement-breakpoint
ALTER TABLE "unimovil"."notification_devices"
	ADD CONSTRAINT "notification_devices_user_id_users_id_fk"
	FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "unimovil"."notification_devices"
	ADD CONSTRAINT "notification_devices_installation_check" CHECK (
		char_length(btrim("installation_id")) BETWEEN 8 AND 120
		AND "installation_id" ~ '^[A-Za-z0-9._:-]+$'
	),
	ADD CONSTRAINT "notification_devices_platform_check" CHECK (
		"platform" IN ('android', 'ios', 'web')
	),
	ADD CONSTRAINT "notification_devices_permission_check" CHECK (
		"permission_status" IN ('granted', 'denied', 'blocked', 'undetermined', 'unsupported')
	),
	ADD CONSTRAINT "notification_devices_token_hash_check" CHECK (
		"token_sha256" IS NULL OR "token_sha256" ~ '^[0-9a-f]{64}$'
	),
	ADD CONSTRAINT "notification_devices_token_revocation_check" CHECK (
		("permission_status" = 'granted' AND "revoked_at" IS NULL)
		OR ("token_sha256" IS NULL AND "token_hint" IS NULL)
	),
	ADD CONSTRAINT "notification_devices_label_check" CHECK (
		"label" IS NULL OR char_length(btrim("label")) BETWEEN 1 AND 80
	);
--> statement-breakpoint
CREATE INDEX "notification_devices_owner_active_idx"
	ON "unimovil"."notification_devices" USING btree ("user_id", "permission_status", "expires_at");
--> statement-breakpoint
CREATE TABLE "unimovil"."notification_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_key" text NOT NULL,
	"category" text NOT NULL,
	"reason_label" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"delivery_status" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_events_user_event_key_unique" UNIQUE("user_id", "event_key")
);
--> statement-breakpoint
ALTER TABLE "unimovil"."notification_events"
	ADD CONSTRAINT "notification_events_user_id_users_id_fk"
	FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "unimovil"."notification_events"
	ADD CONSTRAINT "notification_events_event_key_check" CHECK (
		char_length(btrim("event_key")) BETWEEN 3 AND 200
	),
	ADD CONSTRAINT "notification_events_category_check" CHECK (
		"category" IN ('favorites', 'own_incidents', 'general_alerts')
	),
	ADD CONSTRAINT "notification_events_text_check" CHECK (
		char_length(btrim("reason_label")) BETWEEN 1 AND 120
		AND char_length(btrim("title")) BETWEEN 1 AND 200
		AND char_length(btrim("body")) BETWEEN 1 AND 600
	),
	ADD CONSTRAINT "notification_events_target_check" CHECK (
		"target_type" IN ('notice', 'incident', 'place', 'transit-stop', 'transit-line')
		AND char_length(btrim("target_id")) BETWEEN 1 AND 160
	),
	ADD CONSTRAINT "notification_events_delivery_status_check" CHECK (
		"delivery_status" IN (
			'in_app_only_provider_pending',
			'in_app_only_no_device',
			'suppressed_quiet_hours'
		)
	);
--> statement-breakpoint
CREATE INDEX "notification_events_owner_created_idx"
	ON "unimovil"."notification_events" USING btree ("user_id", "created_at", "id");
--> statement-breakpoint
ALTER TABLE "unimovil"."notification_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "unimovil"."notification_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "notification_devices_owner_all" ON "unimovil"."notification_devices"
	FOR ALL TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "notification_devices_runtime_read" ON "unimovil"."notification_devices"
	FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY "notification_events_owner_all" ON "unimovil"."notification_events"
	FOR ALL TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "notification_events_runtime_all" ON "unimovil"."notification_events"
	FOR ALL TO unimovil_runtime USING (true) WITH CHECK (true);
CREATE POLICY "favorites_runtime_read" ON "unimovil"."favorites"
	FOR SELECT TO unimovil_runtime USING (true);
CREATE POLICY "user_preferences_runtime_read" ON "unimovil"."user_preferences"
	FOR SELECT TO unimovil_runtime USING (true);
--> statement-breakpoint
GRANT SELECT ON "unimovil"."favorites" TO unimovil_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON "unimovil"."notification_devices", "unimovil"."notification_events" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "unimovil"."notification_devices", "unimovil"."notification_events" TO unimovil_runtime;
