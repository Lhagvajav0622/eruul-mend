CREATE TABLE IF NOT EXISTS "access_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"patient_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "access_logs_patient_idx" ON "access_logs" ("patient_id","created_at");
