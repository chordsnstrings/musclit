import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, schema as s } from "@musclit/db";
import type { AlertKind } from "@musclit/db/schema";
import { sendEmail } from "../email";
import { mean } from "./core";
import { loadJobs } from "./data";
import { usd } from "./format";

export const COST_LIMIT_MICROS = 100_000; // $0.10 per video
export const FAILURE_LIMIT = 0.05; // 5% in an hour
const MIN_SAMPLE = 5; // don't alert on 1 failure out of 2

type Found = { kind: AlertKind; key: string; message: string; value?: number };

/** Checks the four alert conditions (docs/PLAN.md §9), stores new alerts once each, and emails the admins. */
export async function checkAlerts(now = new Date()) {
  const found: Found[] = [];
  const day = new Date(now.getTime() - 86_400_000), hour = new Date(now.getTime() - 3_600_000);

  const recent = (await loadJobs({ range: { from: day, to: now } })).filter((j) => j.usage);
  const avg = mean(recent.map((j) => j.cost.total + j.feeMicros));
  if (avg !== null && avg > COST_LIMIT_MICROS) {
    found.push({ kind: "cost_per_video", key: now.toISOString().slice(0, 10), value: avg / 1e6,
      message: `Average cost per video is ${usd(avg)} over the last 24 hours (limit ${usd(COST_LIMIT_MICROS)}), across ${recent.length} videos.` });
  }

  const ended = await db.select({ status: s.jobs.status, n: sql<number>`count(*)::int` }).from(s.jobs)
    .where(and(gte(s.jobs.updatedAt, hour), inArray(s.jobs.status, ["done", "failed", "review", "qc_warning", "rejected"]))).groupBy(s.jobs.status);
  const total = ended.reduce((a, r) => a + r.n, 0), failed = ended.find((r) => r.status === "failed")?.n ?? 0;
  if (total >= MIN_SAMPLE && failed / total > FAILURE_LIMIT) {
    found.push({ kind: "failure_rate", key: now.toISOString().slice(0, 13), value: failed / total,
      message: `${failed} of ${total} videos failed in the last hour (${((failed / total) * 100).toFixed(1)}%, limit 5%).` });
  }

  for (const w of await db.select().from(s.webhookEvents).where(and(eq(s.webhookEvents.status, "failed"), gte(s.webhookEvents.receivedAt, day)))) {
    found.push({ kind: "webhook_failure", key: w.id, message: `Stripe webhook ${w.type} (${w.id}) failed: ${w.error ?? "no detail"}.` });
  }

  const orphans = await db.select({ id: s.purchases.id, amount: s.purchases.amountCents }).from(s.purchases)
    .leftJoin(s.creditLots, eq(s.creditLots.purchaseId, s.purchases.id))
    .where(and(isNull(s.creditLots.id), gte(s.purchases.paidAt, new Date(now.getTime() - 7 * 86_400_000)), lt(s.purchases.paidAt, new Date(now.getTime() - 600_000))));
  for (const o of orphans) {
    found.push({ kind: "payment_without_credits", key: o.id, message: `Purchase ${o.id} ($${(o.amount / 100).toFixed(2)}) was paid but no Reels were granted.` });
  }

  const created: Found[] = [];
  for (const f of found) {
    const [exists] = await db.select({ id: s.alerts.id }).from(s.alerts).where(and(eq(s.alerts.kind, f.kind), eq(s.alerts.key, f.key))).limit(1);
    if (exists) continue;
    await db.insert(s.alerts).values({ id: randomUUID(), kind: f.kind, key: f.key, message: f.message, value: f.value ?? null });
    created.push(f);
  }
  if (created.length) {
    const to = process.env.ALERT_EMAIL ? [process.env.ALERT_EMAIL]
      : (await db.select({ email: s.user.email }).from(s.user).where(eq(s.user.role, "admin"))).map((r) => r.email);
    const text = created.map((c) => `- ${c.message}`).join("\n") + `\n\nOpen the admin: ${process.env.NEXT_PUBLIC_APP_URL ?? ""}/admin/alerts`;
    await Promise.all(to.map((t) => sendEmail(t, `Musclit alert: ${created.length} new`, text)));
    await db.update(s.alerts).set({ emailedAt: new Date() }).where(and(isNull(s.alerts.emailedAt), inArray(s.alerts.key, created.map((c) => c.key))));
  }
  return { checked: found.length, created: created.length };
}
