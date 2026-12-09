CREATE TABLE "items" (
	"id" text PRIMARY KEY NOT NULL,
	"connector" text,
	"status" text,
	"last_successful_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
