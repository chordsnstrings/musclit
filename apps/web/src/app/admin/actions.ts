"use server";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema as s } from "@musclit/db";
import { checkAlerts } from "@/lib/admin/alerts";
import { audit } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";

export type ActionState = { ok?: string; error?: string } | null;
const money = z.coerce.number().finite().min(0).max(1_000_000);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-01");

export async function addFixedCost(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const p = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/, "Pick a month"), label: z.string().trim().min(2).max(80), amount: money })
    .safeParse({ month: f.get("month"), label: f.get("label"), amount: f.get("amount") });
  if (!p.success) return { error: p.error.issues[0].message };
  const row = { id: randomUUID(), month: p.data.month, label: p.data.label, amountCents: Math.round(p.data.amount * 100), createdBy: me.id };
  await db.insert(s.fixedCosts).values(row);
  await audit(me, "fixed_cost.add", row.id, row);
  revalidatePath("/admin", "layout");
  return { ok: `Added ${row.label} for ${row.month}.` };
}

export async function deleteFixedCost(f: FormData) {
  const me = await requireAdmin();
  const id = String(f.get("id"));
  const [row] = await db.delete(s.fixedCosts).where(eq(s.fixedCosts.id, id)).returning();
  if (row) await audit(me, "fixed_cost.delete", id, row);
  revalidatePath("/admin", "layout");
}

export async function addModelPrice(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const p = z.object({ model: z.string().trim().regex(/^claude-[a-z0-9-]+$/, "Use a Claude model id"), input: money, output: money, from: dateStr })
    .safeParse({ model: f.get("model"), input: f.get("input"), output: f.get("output"), from: f.get("from") });
  if (!p.success) return { error: p.error.issues[0].message };
  const row = { id: randomUUID(), model: p.data.model, inputPerMtokMicros: Math.round(p.data.input * 1e6), outputPerMtokMicros: Math.round(p.data.output * 1e6), effectiveFrom: p.data.from };
  await db.insert(s.modelPrices).values(row);
  await audit(me, "model_price.add", row.id, row);
  revalidatePath("/admin", "layout");
  return { ok: `${row.model} from ${row.effectiveFrom} saved. Videos made since then use it.` };
}

export async function addInfraRate(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const p = z.object({ kind: z.enum(["cpu_hour", "storage_gb_month", "egress_gb"]), rate: money, from: dateStr })
    .safeParse({ kind: f.get("kind"), rate: f.get("rate"), from: f.get("from") });
  if (!p.success) return { error: p.error.issues[0].message };
  const row = { id: randomUUID(), kind: p.data.kind, rateMicros: Math.round(p.data.rate * 1e6), effectiveFrom: p.data.from };
  await db.insert(s.infraRates).values(row);
  await audit(me, "infra_rate.add", row.id, row);
  revalidatePath("/admin", "layout");
  return { ok: "Rate saved." };
}

/** Give Reels (a free manual lot, worth $0 of revenue) or take unused ones back (oldest first). Always with a reason. */
export async function adjustReels(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const p = z.object({ email: z.string().trim().toLowerCase().email(), delta: z.coerce.number().int().min(-1000).max(1000).refine((n) => n !== 0, "Enter how many Reels"), reason: z.string().trim().min(3, "Say why").max(200) })
    .safeParse({ email: f.get("email"), delta: f.get("delta"), reason: f.get("reason") });
  if (!p.success) return { error: p.error.issues[0].message };
  const [u] = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.email, p.data.email));
  if (!u) return { error: "No account with that email." };
  const { delta, reason } = p.data;
  const result = await db.transaction(async (tx) => {
    if (delta > 0) {
      const lotId = randomUUID();
      await tx.insert(s.creditLots).values({ id: lotId, userId: u.id, source: "manual", credits: delta, remaining: delta });
      await tx.insert(s.creditEvents).values({ id: randomUUID(), userId: u.id, lotId, kind: "grant", delta, actorId: me.id, note: reason });
      return null;
    }
    let need = -delta;
    const lots = await tx.select().from(s.creditLots).where(and(eq(s.creditLots.userId, u.id), gt(s.creditLots.remaining, 0))).orderBy(asc(s.creditLots.createdAt));
    if (lots.reduce((a, l) => a + l.remaining, 0) < need) return "They don't have that many unused Reels.";
    for (const l of lots) {
      if (!need) break;
      const take = Math.min(need, l.remaining);
      await tx.update(s.creditLots).set({ remaining: l.remaining - take }).where(eq(s.creditLots.id, l.id));
      await tx.insert(s.creditEvents).values({ id: randomUUID(), userId: u.id, lotId: l.id, kind: "adjust", delta: -take, actorId: me.id, note: reason });
      need -= take;
    }
    return null;
  });
  if (result) return { error: result };
  await audit(me, "reels.adjust", u.id, { email: p.data.email, delta, reason });
  revalidatePath("/admin", "layout");
  return { ok: `${delta > 0 ? "Gave" : "Took back"} ${Math.abs(delta)} Reel${Math.abs(delta) === 1 ? "" : "s"} ${delta > 0 ? "to" : "from"} ${p.data.email}.` };
}

export async function runAlertChecks(): Promise<ActionState> {
  const me = await requireAdmin();
  const r = await checkAlerts();
  await audit(me, "alerts.check", null, r);
  revalidatePath("/admin", "layout");
  return { ok: r.created ? `${r.created} new alert${r.created === 1 ? "" : "s"} (emailed).` : "All clear: no new alerts." };
}

export async function resolveAlert(f: FormData) {
  const me = await requireAdmin();
  const id = String(f.get("id"));
  await db.update(s.alerts).set({ resolvedAt: new Date() }).where(eq(s.alerts.id, id));
  await audit(me, "alert.resolve", id);
  revalidatePath("/admin", "layout");
}
