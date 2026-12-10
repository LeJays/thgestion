CREATE TABLE IF NOT EXISTS "wedding_programs" (
	"workspace" text,
	"wedding_id" text,
	"days" jsonb NOT NULL,
	CONSTRAINT "wedding_programs_pkey" PRIMARY KEY("workspace","wedding_id")
);
