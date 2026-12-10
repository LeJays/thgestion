CREATE TABLE IF NOT EXISTS "vendor_contacts" (
	"workspace" text,
	"id" text,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	CONSTRAINT "vendor_contacts_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "vendor_contacts_name_idx" ON "vendor_contacts" ("workspace",lower("name"));