CREATE TABLE IF NOT EXISTS "packages" (
	"id" text PRIMARY KEY NOT NULL,
	"name_mn" text NOT NULL,
	"name_en" text NOT NULL,
	"description_mn" text DEFAULT '' NOT NULL,
	"description_en" text DEFAULT '' NOT NULL,
	"price" integer NOT NULL,
	"department_slug" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "packages" ("id", "name_mn", "name_en", "description_mn", "description_en", "price", "department_slug", "items") VALUES (
	'full-checkup',
	'Бүтэн биеийн шинжилгээ',
	'Full body check-up',
	'Цус, шээс, зүрх, элэг, бөөрний 12 үзүүлэлт, дотрын эмчийн үзлэгтэй',
	'12 markers: blood, urine, heart, liver, kidneys, with an internal medicine visit',
	100000,
	'internal',
	'[{"mn":"Цусны ерөнхий шинжилгээ","en":"Complete blood count"},{"mn":"Сахар, холестерин","en":"Glucose, cholesterol"},{"mn":"Элэг, бөөрний үйл ажиллагаа","en":"Liver and kidney function"},{"mn":"Шээсний шинжилгээ","en":"Urinalysis"},{"mn":"Зүрхний цахилгаан бичлэг (ЭКГ)","en":"ECG"},{"mn":"Дотрын эмчийн үзлэг, зөвлөгөө","en":"Internal medicine consultation"}]'::jsonb
) ON CONFLICT ("id") DO NOTHING;
