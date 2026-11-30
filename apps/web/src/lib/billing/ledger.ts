import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { db, schema as s } from "@musclit/db";
import type { LotSource } from "@musclit/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Reels a trainer can still use. */
export async function reelsLeft(userId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`coalesce(sum(${s.creditLots.remaining}), 0)::int` }).from(s.creditLots).where(eq(s.creditLots.userId, userId));
  return r.n;
}

/** Record a paid purchase and grant its Reels as one lot (net price and fee spread per Reel). */
export async function grantPurchase(tx: Tx, p: {
  userId: string; kind: "single" | "batch" | "plan"; credits: number; amountCents: number; taxCents: number; feeCents: number;
  stripeObjectId: string; paymentIntentId: string | null; chargeId: string | null; paidAt: Date; eventId: string;
}) {
  const purchaseId = `pur_${randomUUID()}`;
  await tx.insert(s.purchases).values({
    id: purchaseId, userId: p.userId, kind: p.kind, stripeObjectId: p.stripeObjectId, stripePaymentIntentId: p.paymentIntentId, stripeChargeId: p.chargeId,
    amountCents: p.amountCents, taxCents: p.taxCents, feeCents: p.feeCents, credits: p.credits, paidAt: p.paidAt,
  });
  const lotId = randomUUID();
  const source: LotSource = p.kind === "plan" ? "monthly" : p.kind;
  await tx.insert(s.creditLots).values({
    id: lotId, userId: p.userId, purchaseId, source, credits: p.credits, remaining: p.credits,
    unitRevenueMicros: Math.round(((p.amountCents - p.taxCents) * 10_000) / p.credits), unitFeeMicros: Math.round((p.feeCents * 10_000) / p.credits), createdAt: p.paidAt,
  });
  await tx.insert(s.creditEvents).values({ id: randomUUID(), userId: p.userId, lotId, kind: "grant", delta: p.credits, stripeEventId: p.eventId, createdAt: p.paidAt });
  return { purchaseId, lotId };
}

/**
 * Spend one Reel on a render: monthly Reels first (they come every month), then the oldest lot. Rows are locked, so two
 * renders can't spend the same Reel. Returns false when there are none left.
 */
export async function spendReel(userId: string, jobId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const lots = await tx.select().from(s.creditLots).where(and(eq(s.creditLots.userId, userId), gt(s.creditLots.remaining, 0)))
      .orderBy(sql`case when ${s.creditLots.source} = 'monthly' then 0 else 1 end`, asc(s.creditLots.createdAt)).limit(1).for("update");
    const lot = lots[0];
    if (!lot) return false;
    await tx.update(s.creditLots).set({ remaining: lot.remaining - 1 }).where(eq(s.creditLots.id, lot.id));
    await tx.insert(s.creditEvents).values({ id: randomUUID(), userId, lotId: lot.id, jobId, kind: "spend", delta: -1 });
    return true;
  });
}

/** Give back the Reel a failed render used (once). The worker does the same in Python when a render fails. */
export async function releaseReel(jobId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const events = await tx.select().from(s.creditEvents).where(eq(s.creditEvents.jobId, jobId)).for("update");
    const net = events.reduce((a, e) => a + (e.kind === "spend" || e.kind === "render_refund" ? e.delta : 0), 0);
    const spend = events.find((e) => e.kind === "spend");
    if (net >= 0 || !spend?.lotId) return false;
    await tx.update(s.creditLots).set({ remaining: sql`${s.creditLots.remaining} + 1` }).where(eq(s.creditLots.id, spend.lotId));
    await tx.insert(s.creditEvents).values({ id: randomUUID(), userId: spend.userId, lotId: spend.lotId, jobId, kind: "render_refund", delta: 1 });
    return true;
  });
}

/** A refund removes that purchase's unused Reels: all of them for a full refund, the refunded share otherwise. */
export async function refundPurchase(tx: Tx, p: { purchaseId: string; refundCents: number; taxCents: number; full: boolean; stripeRefundId: string; eventId: string; at: Date }) {
  const [lot] = await tx.select().from(s.creditLots).where(eq(s.creditLots.purchaseId, p.purchaseId)).for("update");
  let removed = 0;
  if (lot) {
    const share = lot.unitRevenueMicros ? Math.floor(((p.refundCents - p.taxCents) * 10_000) / lot.unitRevenueMicros) : 0;
    removed = Math.min(lot.remaining, p.full ? lot.remaining : share);
    if (removed > 0) {
      await tx.update(s.creditLots).set({ remaining: lot.remaining - removed }).where(eq(s.creditLots.id, lot.id));
      await tx.insert(s.creditEvents).values({ id: randomUUID(), userId: lot.userId, lotId: lot.id, kind: "purchase_refund", delta: -removed, stripeEventId: p.eventId, createdAt: p.at });
    }
  }
  await tx.insert(s.refunds).values({ id: randomUUID(), purchaseId: p.purchaseId, stripeRefundId: p.stripeRefundId, amountCents: p.refundCents, taxCents: p.taxCents, creditsRemoved: removed, refundedAt: p.at });
  return removed;
}
