CREATE TABLE IF NOT EXISTS "billing_settings" (
	"workspace" text PRIMARY KEY,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "equipment" (
	"workspace" text,
	"id" text,
	"name" text NOT NULL,
	"category" text DEFAULT '' NOT NULL,
	"serial" text DEFAULT '' NOT NULL,
	"purchase_date" date,
	"purchase_price" integer DEFAULT 0 NOT NULL,
	"current_value" integer NOT NULL,
	"status" text DEFAULT 'En service' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	CONSTRAINT "equipment_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "invoices" (
	"workspace" text,
	"id" text,
	"wedding_id" text NOT NULL,
	"kind" text NOT NULL,
	"number" text NOT NULL,
	"issue_date" date NOT NULL,
	"due_date" date,
	"status" text NOT NULL,
	"client" text NOT NULL,
	"total" integer NOT NULL,
	"paid" integer DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"source_id" text,
	CONSTRAINT "invoices_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_number_idx" ON "invoices" ("workspace","number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_wedding_idx" ON "invoices" ("workspace","wedding_id");