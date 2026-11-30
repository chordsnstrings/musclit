import "server-only";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema as s } from "@musclit/db";
import {
  ZERO_COST, jobCost, type Cost, type EventRow, type FixedRow, type InfraRate, type JobRow, type ModelPrice, type Prices,
  type PurchaseRow, type Range, type RefundRow, type Usage,
} from "./core";

export async function loadPrices(): Promise<Prices> {
  const [models, infra] = await Promise.all([db.select().from(s.modelPrices), db.select().from(s.infraRates)]);
  return {
    models: models.map((m) => ({ model: m.model, inputPerMtokMicros: m.inputPerMtokMicros, outputPerMtokMicros: m.outputPerMtokMicros, effectiveFrom: String(m.effectiveFrom) })) as ModelPrice[],
    infra: infra.map((r) => ({ kind: r.kind, rateMicros: r.rateMicros, effectiveFrom: String(r.effectiveFrom) })) as InfraRate[],
  };
}

export type JobView = JobRow & {
  userId: string; email: string; exerciseId: string | null; name: string | null; style: string | null; planSource: string | null;
  errorCode: string | null; renderSeconds: number | null; analyseSeconds: number | null; usage: Usage | null; feeMicros: number; revenueMicros: number;
};

/** Videos (jobs) with their usage, cost and, when a Reel paid for them, the revenue and Stripe fee of that Reel. */
export async function loadJobs(where: { range?: { from: Date; to: Date }; userId?: string; ids?: string[] } = {}, prices?: Prices): Promise<JobView[]> {
  const p = prices ?? (await loadPrices());
  const conds = [
    where.range ? gte(s.jobs.createdAt, where.range.from) : undefined,
    where.range ? lt(s.jobs.createdAt, where.range.to) : undefined,
    where.userId ? eq(s.jobs.userId, where.userId) : undefined,
    where.ids ? inArray(s.jobs.id, where.ids) : undefined,
  ].filter(Boolean);
  const rows = await db
    .select({ job: s.jobs, usage: s.jobUsage, email: s.user.email })
    .from(s.jobs)
    .leftJoin(s.jobUsage, eq(s.jobUsage.jobId, s.jobs.id))
    .innerJoin(s.user, eq(s.user.id, s.jobs.userId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(s.jobs.createdAt));
  // net spend per job (a spend, minus a render refund) with the lot's unit values
  const ids = rows.map((r) => r.job.id);
  const spends = ids.length
    ? await db.select({ jobId: s.creditEvents.jobId, delta: s.creditEvents.delta, rev: s.creditLots.unitRevenueMicros, fee: s.creditLots.unitFeeMicros })
        .from(s.creditEvents).innerJoin(s.creditLots, eq(s.creditLots.id, s.creditEvents.lotId))
        .where(and(inArray(s.creditEvents.jobId, ids), inArray(s.creditEvents.kind, ["spend", "render_refund"])))
    : [];
  const paid = new Map<string, { rev: number; fee: number }>();
  for (const e of spends) {
    const cur = paid.get(e.jobId!) ?? { rev: 0, fee: 0 };
    paid.set(e.jobId!, { rev: cur.rev - e.delta * e.rev, fee: cur.fee - e.delta * e.fee });
  }
  return rows.map(({ job, usage, email }) => {
    const u: Usage | null = usage ? { ...usage } : null;
    const cost: Cost = u ? jobCost(u, job.createdAt, p) : ZERO_COST;
    const pr = paid.get(job.id) ?? { rev: 0, fee: 0 };
    return {
      id: job.id, createdAt: job.createdAt, status: job.status, cost, userId: job.userId, email, exerciseId: job.exerciseId,
      name: job.choices?.name ?? (job.plan as { display_name?: string } | null)?.display_name ?? null, style: job.choices?.style ?? null,
      planSource: job.planSource, errorCode: job.errorCode, renderSeconds: usage?.renderSeconds ?? null, analyseSeconds: usage?.analyseSeconds ?? null,
      usage: u, feeMicros: pr.fee, revenueMicros: pr.rev,
    };
  });
}

const inR = <T>(col: T, r: { from: Date; to: Date }) => [gte(col as never, r.from), lt(col as never, r.to)];

export async function loadPurchases(r?: { from: Date; to: Date }, userId?: string) {
  const conds = [...(r ? inR(s.purchases.paidAt, r) : []), userId ? eq(s.purchases.userId, userId) : undefined].filter(Boolean);
  return db.select({ p: s.purchases, email: s.user.email }).from(s.purchases).innerJoin(s.user, eq(s.user.id, s.purchases.userId))
    .where(conds.length ? and(...conds) : undefined).orderBy(desc(s.purchases.paidAt));
}

/** Refunds with the per-Reel net price of the purchase's lot (to split refunds of used and unused Reels). */
export async function loadRefunds(r?: { from: Date; to: Date }): Promise<(RefundRow & { id: string; userId: string; email: string })[]> {
  const rows = await db.select({ f: s.refunds, userId: s.purchases.userId, email: s.user.email, unit: sql<number>`coalesce((select max(${s.creditLots.unitRevenueMicros}) from ${s.creditLots} where ${s.creditLots.purchaseId} = ${s.refunds.purchaseId}), 0)` })
    .from(s.refunds).innerJoin(s.purchases, eq(s.purchases.id, s.refunds.purchaseId)).innerJoin(s.user, eq(s.user.id, s.purchases.userId))
    .where(r ? and(...inR(s.refunds.refundedAt, r)) : undefined).orderBy(desc(s.refunds.refundedAt));
  return rows.map(({ f, userId, email, unit }) => ({ ...f, userId, email, unitRevenueMicros: Number(unit) }));
}

export type LedgerRow = EventRow & { id: string; userId: string; email: string; lotId: string | null; source: string | null; note: string | null; actorId: string | null };
export async function loadEvents(r?: { from: Date; to: Date }, userId?: string, limit?: number): Promise<LedgerRow[]> {
  const conds = [...(r ? inR(s.creditEvents.createdAt, r) : []), userId ? eq(s.creditEvents.userId, userId) : undefined].filter(Boolean);
  const q = db.select({ e: s.creditEvents, lot: s.creditLots, email: s.user.email }).from(s.creditEvents)
    .leftJoin(s.creditLots, eq(s.creditLots.id, s.creditEvents.lotId)).innerJoin(s.user, eq(s.user.id, s.creditEvents.userId))
    .where(conds.length ? and(...conds) : undefined).orderBy(desc(s.creditEvents.createdAt));
  const rows = limit ? await q.limit(limit) : await q;
  return rows.map(({ e, lot, email }) => ({
    id: e.id, kind: e.kind, delta: e.delta, createdAt: e.createdAt, jobId: e.jobId, userId: e.userId, email, lotId: e.lotId,
    source: lot?.source ?? null, unitRevenueMicros: lot?.unitRevenueMicros ?? 0, unitFeeMicros: lot?.unitFeeMicros ?? 0, note: e.note, actorId: e.actorId,
  }));
}

export async function loadFixed(r?: { from: Date; to: Date }): Promise<(FixedRow & { id: string; label: string; createdAt: Date })[]> {
  const rows = await db.select().from(s.fixedCosts).orderBy(desc(s.fixedCosts.month), s.fixedCosts.label);
  if (!r) return rows;
  const from = r.from.toISOString().slice(0, 7), to = new Date(r.to.getTime() - 1).toISOString().slice(0, 7);
  return rows.filter((f) => f.month >= from && f.month <= to);
}

/** Everything the P&L needs for a range. */
export async function loadPnl(r: Range) {
  const prices = await loadPrices();
  const [purchases, refunds, events, jobs, fixed] = await Promise.all([
    loadPurchases(r), loadRefunds(r), loadEvents(r), loadJobs({ range: r }, prices), loadFixed(r),
  ]);
  return {
    purchases: purchases.map(({ p }) => p as PurchaseRow), refunds, events, jobs, fixed,
  };
}

export const loadSubscriptions = () =>
  db.select({ sub: s.subscriptions, email: s.user.email }).from(s.subscriptions).innerJoin(s.user, eq(s.user.id, s.subscriptions.userId)).orderBy(desc(s.subscriptions.startedAt));
