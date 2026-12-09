CREATE TABLE "employees" (
	"workspace" text,
	"id" text,
	"name" text NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"salary" integer NOT NULL,
	"start_date" date NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "employees_pkey" PRIMARY KEY("workspace","id")
);
--> statement-breakpoint
ALTER TABLE "company_expenses" ADD COLUMN "employee_id" text;--> statement-breakpoint
ALTER TABLE "company_expenses" ADD COLUMN "pay_period" text;--> statement-breakpoint
ALTER TABLE "company_expenses" ADD COLUMN "pay_kind" text;--> statement-breakpoint
CREATE UNIQUE INDEX "company_expenses_salary_once_idx" ON "company_expenses" ("workspace","employee_id","pay_period") WHERE pay_kind = 'salary';