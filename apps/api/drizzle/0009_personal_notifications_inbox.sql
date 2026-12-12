CREATE TABLE "unimovil"."personal_notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "event_key" text NOT NULL,
  "category" text NOT NULL,
  "event_type" text NOT NULL,
  "resource_type" text NOT NULL,
  "resource_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "read_at" timestamp with time zone,
  CONSTRAINT "personal_notifications_category_check"
    CHECK ("category" IN ('favorites', 'own_incidents', 'general')),
  CONSTRAINT "personal_notifications_event_type_check"
    CHECK ("event_type" IN ('notice_published', 'incident_status_changed')),
  CONSTRAINT "personal_notifications_resource_type_check"
    CHECK ("resource_type" IN ('notice', 'incident')),
  CONSTRAINT "personal_notifications_event_key_check"
    CHECK (char_length("event_key") BETWEEN 1 AND 200),
  CONSTRAINT "personal_notifications_resource_id_check"
    CHECK (char_length("resource_id") BETWEEN 1 AND 160)
);
--> statement-breakpoint
ALTER TABLE "unimovil"."personal_notifications"
  ADD CONSTRAINT "personal_notifications_user_id_users_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id")
  ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "personal_notifications_owner_event_idx"
  ON "unimovil"."personal_notifications" USING btree ("user_id", "event_key");
--> statement-breakpoint
CREATE INDEX "personal_notifications_owner_created_idx"
  ON "unimovil"."personal_notifications" USING btree ("user_id", "created_at", "id");
--> statement-breakpoint
ALTER TABLE "unimovil"."personal_notifications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "personal_notifications_owner_read"
  ON "unimovil"."personal_notifications"
  FOR SELECT TO authenticated
  USING ("user_id" = auth.uid());
--> statement-breakpoint
CREATE POLICY "personal_notifications_owner_update"
  ON "unimovil"."personal_notifications"
  FOR UPDATE TO authenticated
  USING ("user_id" = auth.uid())
  WITH CHECK ("user_id" = auth.uid());
--> statement-breakpoint
CREATE POLICY "personal_notifications_owner_delete"
  ON "unimovil"."personal_notifications"
  FOR DELETE TO authenticated
  USING ("user_id" = auth.uid());
--> statement-breakpoint
CREATE POLICY "personal_notifications_runtime_all"
  ON "unimovil"."personal_notifications"
  FOR ALL TO unimovil_runtime
  USING (true)
  WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY "favorites_runtime_notification_read"
  ON "unimovil"."favorites"
  FOR SELECT TO unimovil_runtime
  USING (true);
--> statement-breakpoint
CREATE POLICY "user_preferences_runtime_notification_read"
  ON "unimovil"."user_preferences"
  FOR SELECT TO unimovil_runtime
  USING (true);
--> statement-breakpoint
GRANT SELECT, DELETE ON "unimovil"."personal_notifications" TO authenticated;
--> statement-breakpoint
GRANT UPDATE ("read_at") ON "unimovil"."personal_notifications" TO authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "unimovil"."personal_notifications" TO unimovil_runtime;
--> statement-breakpoint
GRANT SELECT ON "unimovil"."favorites", "unimovil"."user_preferences" TO unimovil_runtime;
