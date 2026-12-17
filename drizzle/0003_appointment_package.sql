ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "price" integer;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "package_id" text;