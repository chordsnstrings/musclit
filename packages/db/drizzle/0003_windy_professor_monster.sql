ALTER TABLE "job_usage" ADD COLUMN "fallback_model" text;--> statement-breakpoint
ALTER TABLE "job_usage" ADD COLUMN "fallback_input_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "job_usage" ADD COLUMN "fallback_output_tokens" integer DEFAULT 0 NOT NULL;