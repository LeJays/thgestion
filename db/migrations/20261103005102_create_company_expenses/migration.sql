CREATE TABLE IF NOT EXISTS "company_expenses" (
	"workspace" text,
	"id" text,
	"date" date NOT NULL,
	"category" text NOT NULL,
	"detail" text NOT NULL,
	"amount" integer NOT NULL,
	CONSTRAINT "company_expenses_pkey" PRIMARY KEY("workspace","id")
);
