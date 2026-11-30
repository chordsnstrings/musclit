ALTER TABLE "jobs" ADD COLUMN "choices" jsonb;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "output_key" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "output" jsonb;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "rendered_at" timestamp with time zone;