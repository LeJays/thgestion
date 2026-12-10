CREATE TABLE IF NOT EXISTS "vendor_receipts" (
	"workspace" text,
	"id" text,
	"number" text NOT NULL,
	"date" date NOT NULL,
	"person" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"amount" integer NOT NULL,
	"payment_method" text DEFAULT '' NOT NULL,
	"purpose" text DEFAULT '' NOT NULL,
	"wedding_id" text,
	"notes" text DEFAULT '' NOT NULL,
	CONSTRAINT "vendor_receipts_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_receipts_workspace_date_idx" ON "vendor_receipts" ("workspace","date");