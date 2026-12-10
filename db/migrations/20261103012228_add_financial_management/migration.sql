CREATE TABLE IF NOT EXISTS "finance_audit" (
	"workspace" text,
	"id" text,
	"date" text NOT NULL,
	"action" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "finance_audit_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "finance_movements" (
	"workspace" text,
	"id" text,
	"account" text NOT NULL,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"date" date NOT NULL,
	"description" text NOT NULL,
	"wedding_id" text,
	CONSTRAINT "finance_movements_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "finance_workspaces" (
	"workspace" text PRIMARY KEY,
	"revision" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "savings_goals" (
	"workspace" text,
	"account" text,
	"amount" integer NOT NULL,
	CONSTRAINT "savings_goals_pkey" PRIMARY KEY("workspace","account")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wedding_records" (
	"workspace" text,
	"id" text,
	"data" jsonb NOT NULL,
	CONSTRAINT "wedding_records_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
ALTER TABLE "company_expenses" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT 'Non précisé' NOT NULL;--> statement-breakpoint
ALTER TABLE "company_expenses" ADD COLUMN IF NOT EXISTS "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "company_expenses" ADD COLUMN IF NOT EXISTS "receipt" text DEFAULT '' NOT NULL;