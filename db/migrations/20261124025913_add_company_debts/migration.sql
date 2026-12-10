CREATE TABLE IF NOT EXISTS "debts" (
	"workspace" text,
	"id" text,
	"direction" text NOT NULL,
	"person" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"amount" integer NOT NULL,
	"date" date NOT NULL,
	"due_date" date,
	"notes" text DEFAULT '' NOT NULL,
	"payments" jsonb DEFAULT '[]' NOT NULL,
	CONSTRAINT "debts_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debts_workspace_direction_idx" ON "debts" ("workspace","direction");