// Costs and operations for /admin (docs/PLAN.md §9). Usage is raw (tokens, CPU seconds, bytes); dollars are worked out
// with the dated price tables, so a price change never rewrites history.
import { date, index, integer, jsonb, pgTable, real, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { jobs } from "./app-schema";

/** Raw usage per video, written by the worker (analyse, then render). */
export const jobUsage = pgTable("job_usage", {
  jobId: text("job_id").primaryKey().references(() => jobs.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  model: text("model"), // Claude model used for the plan (null: catalogue plan)
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  fallbackModel: text("fallback_model"), // second call when confidence was low
  fallbackInputTokens: integer("fallback_input_tokens").notNull().default(0),
  fallbackOutputTokens: integer("fallback_output_tokens").notNull().default(0),
  analyseCpuS: real("analyse_cpu_s").notNull().default(0),
  previewCpuS: real("preview_cpu_s").notNull().default(0),
  renderCpuS: real("render_cpu_s").notNull().default(0),
  uploadBytes: integer("upload_bytes").notNull().default(0),
  workBytes: integer("work_bytes").notNull().default(0), // working files kept for the render step
  outputBytes: integer("output_bytes").notNull().default(0),
  downloads: integer("downloads").notNull().default(0),
  renderSeconds: real("render_seconds"), // wall clock, for "render time"
  analyseSeconds: real("analyse_seconds"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** USD per million tokens, in micros (1 USD = 1,000,000). The row with the latest effective_from on or before a job's date applies. */
export const modelPrices = pgTable(
  "model_prices",
  {
    id: text("id").primaryKey(),
    model: text("model").notNull(),
    inputPerMtokMicros: integer("input_per_mtok_micros").notNull(),
    outputPerMtokMicros: integer("output_per_mtok_micros").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    note: text("note"),
  },
  (t) => [index("model_prices_model_idx").on(t.model, t.effectiveFrom)],
);

export type InfraKind = "cpu_hour" | "storage_gb_month" | "egress_gb"; // cpu_hour: per CPU-hour of worker time
/** Unit rates for per-video infrastructure, in micros. Dated like model prices. */
export const infraRates = pgTable("infra_rates", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<InfraKind>().notNull(),
  rateMicros: integer("rate_micros").notNull(),
  effectiveFrom: date("effective_from").notNull(),
  note: text("note"),
});

/** Monthly costs not counted per video (database, web server, email, domain...). */
export const fixedCosts = pgTable(
  "fixed_costs",
  {
    id: text("id").primaryKey(),
    month: text("month").notNull(), // YYYY-MM
    label: text("label").notNull(),
    amountCents: integer("amount_cents").notNull(),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fixed_costs_month_idx").on(t.month)],
);

/** Every admin action. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    target: text("target"),
    details: jsonb("details"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
);

export type AlertKind = "cost_per_video" | "failure_rate" | "webhook_failure" | "payment_without_credits";
export const alerts = pgTable(
  "alerts",
  {
    id: text("id").primaryKey(),
    kind: text("kind").$type<AlertKind>().notNull(),
    key: text("key").notNull(), // de-duplicates: one alert per kind+key (e.g. the hour, the event id)
    message: text("message").notNull(),
    value: real("value"),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("alerts_kind_key_idx").on(t.kind, t.key), index("alerts_created_idx").on(t.createdAt)],
);
