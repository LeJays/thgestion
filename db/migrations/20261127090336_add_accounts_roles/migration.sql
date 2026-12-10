CREATE TABLE IF NOT EXISTS "workspace_members" (
	"email" text PRIMARY KEY,
	"workspace" text NOT NULL,
	"role" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"added_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance_audit" ADD COLUMN IF NOT EXISTS "actor" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workspace_members_workspace_idx" ON "workspace_members" ("workspace");