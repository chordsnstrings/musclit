-- Default unit prices (editable in /admin/settings; new rows are dated, so history is kept).
-- Claude list prices checked 2026-11-30 (Haiku 5.5 prices are for prompts up to 100K tokens).
INSERT INTO "model_prices" ("id", "model", "input_per_mtok_micros", "output_per_mtok_micros", "effective_from", "note") VALUES
  ('seed-haiku-5-5', 'claude-haiku-5-5', 100000, 500000, '2026-01-01', 'Anthropic list price, checked 2026-11-30'),
  ('seed-sonnet-5-5', 'claude-sonnet-5-5', 2000000, 10000000, '2026-01-01', 'Anthropic list price, checked 2026-11-30')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
-- Worker CPU: a $24/month 2 vCPU droplet = $24 / (2 x 720 h) per CPU-hour. Spaces: $0.02 per GB-month stored, $0.01 per GB out.
INSERT INTO "infra_rates" ("id", "kind", "rate_micros", "effective_from", "note") VALUES
  ('seed-cpu', 'cpu_hour', 16667, '2026-01-01', 'DO 2 vCPU / 4 GB droplet, $24 a month'),
  ('seed-storage', 'storage_gb_month', 20000, '2026-01-01', 'DO Spaces, beyond the included 250 GB'),
  ('seed-egress', 'egress_gb', 10000, '2026-01-01', 'DO Spaces, beyond the included 1 TB')
ON CONFLICT ("id") DO NOTHING;
