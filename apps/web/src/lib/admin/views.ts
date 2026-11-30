import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema as s } from "@musclit/db";
import { buckets, centsToMicros, keyOf, liabilityAt, mean, percentile, pnl, ratio, type Range } from "./core";
import { loadEvents, loadJobs, loadPnl, loadPurchases, loadRefunds, loadSubscriptions, type JobView } from "./data";

export async function overview(r: Range) {
  const bks = buckets(r);
  const [d, subs, allEvents] = await Promise.all([loadPnl(r), loadSubscriptions(), loadEvents()]);
  const p = pnl(bks, r.group, d);
  const done = d.jobs.filter((j) => j.status === "done");
  const ended = d.jobs.filter((j) => j.status === "done" || j.status === "failed");
  const now = new Date();
  const active = subs.filter(({ sub }) => sub.status === "active");
  return {
    p, bks,
    videos: done.length,
    analyses: d.jobs.length,
    failureRate: ratio(d.jobs.filter((j) => j.status === "failed").length, ended.length),
    avgCost: mean(done.map((j) => j.cost.total + j.feeMicros)),
    mrr: active.reduce((a, { sub }) => a + centsToMicros(sub.priceCents), 0),
    activeSubs: active.length,
    liability: liabilityAt(allEvents, now),
    customers: new Set(d.purchases.map((x) => x.userId)).size,
    openAlerts: (await db.select({ n: sql<number>`count(*)::int` }).from(s.alerts).where(sql`${s.alerts.resolvedAt} is null`))[0].n,
  };
}

export type CustomerRow = {
  userId: string; email: string; joined: Date; firstPaid: Date | null; lastPaid: Date | null; purchases: number; netPaid: number;
  fees: number; reelsBought: number; reelsUsed: number; reelsLeft: number; liability: number; videos: number; cost: number; margin: number; plan: string | null;
};

/** Lifetime value per paying customer: net paid (after VAT and refunds), what they cost us, and what's still owed. */
export async function customers(userId?: string): Promise<CustomerRow[]> {
  const [purchases, refunds, events, jobs, subs, users] = await Promise.all([
    loadPurchases(undefined, userId), loadRefunds(), loadEvents(undefined, userId), loadJobs(userId ? { userId } : {}), loadSubscriptions(),
    db.select({ id: s.user.id, email: s.user.email, createdAt: s.user.createdAt }).from(s.user).where(userId ? eq(s.user.id, userId) : undefined),
  ]);
  const rows = new Map<string, CustomerRow>();
  const get = (id: string) => {
    let c = rows.get(id);
    if (!c) {
      const u = users.find((x) => x.id === id);
      c = { userId: id, email: u?.email ?? id, joined: u?.createdAt ?? new Date(0), firstPaid: null, lastPaid: null, purchases: 0, netPaid: 0, fees: 0, reelsBought: 0, reelsUsed: 0, reelsLeft: 0, liability: 0, videos: 0, cost: 0, margin: 0, plan: null };
      rows.set(id, c);
    }
    return c;
  };
  for (const { p } of purchases) {
    const c = get(p.userId);
    c.purchases += 1; c.netPaid += centsToMicros(p.amountCents - p.taxCents); c.fees += centsToMicros(p.feeCents); c.reelsBought += p.credits;
    if (!c.firstPaid || p.paidAt < c.firstPaid) c.firstPaid = p.paidAt;
    if (!c.lastPaid || p.paidAt > c.lastPaid) c.lastPaid = p.paidAt;
  }
  for (const f of refunds) if (rows.has(f.userId)) get(f.userId).netPaid -= centsToMicros(f.amountCents - f.taxCents);
  for (const e of events) {
    if (!rows.has(e.userId)) continue;
    const c = get(e.userId);
    c.reelsLeft += e.delta; c.liability += e.delta * e.unitRevenueMicros;
    if (e.kind === "spend") c.reelsUsed += 1;
    if (e.kind === "render_refund") c.reelsUsed -= 1;
  }
  for (const j of jobs) {
    if (!rows.has(j.userId)) continue;
    const c = get(j.userId);
    c.cost += j.cost.total; if (j.status === "done") c.videos += 1;
  }
  for (const { sub } of subs) if (rows.has(sub.userId) && sub.status !== "canceled") get(sub.userId).plan = sub.status;
  for (const c of rows.values()) c.margin = c.netPaid - c.fees - c.cost;
  return [...rows.values()].sort((a, b) => b.netPaid - a.netPaid);
}

/** MRR at the end of each bucket, new and cancelled plans per bucket, churn = cancelled / active at the start. */
export async function subscribers(r: Range) {
  const subs = await loadSubscriptions();
  const bks = buckets(r);
  const activeAt = (t: Date) => subs.filter(({ sub }) => sub.startedAt < t && (!sub.canceledAt || sub.canceledAt >= t));
  const series = bks.map((b) => {
    const atStart = activeAt(b.start).length;
    const churned = subs.filter(({ sub }) => sub.canceledAt && sub.canceledAt >= b.start && sub.canceledAt < b.end).length;
    return {
      bucket: b, mrr: activeAt(b.end).reduce((a, { sub }) => a + centsToMicros(sub.priceCents), 0), active: activeAt(b.end).length,
      started: subs.filter(({ sub }) => sub.startedAt >= b.start && sub.startedAt < b.end).length, churned, churn: ratio(churned, atStart),
    };
  });
  const startActive = activeAt(r.from).length;
  const churnedInRange = subs.filter(({ sub }) => sub.canceledAt && sub.canceledAt >= r.from && sub.canceledAt < r.to).length;
  return { subs, series, churn: ratio(churnedInRange, startActive), startActive, churnedInRange };
}

export function videoStats(jobs: JobView[], r: Range) {
  const bks = buckets(r);
  const by = new Map(bks.map((b) => [b.key, { done: 0, failed: 0, rejected: 0, other: 0 }]));
  for (const j of jobs) {
    const b = by.get(keyOf(j.createdAt, r.group)); if (!b) continue;
    if (j.status === "done") b.done++; else if (j.status === "failed") b.failed++; else if (j.status === "rejected") b.rejected++; else b.other++;
  }
  const render = jobs.map((j) => j.renderSeconds).filter((v): v is number => v !== null);
  const analyse = jobs.map((j) => j.analyseSeconds).filter((v): v is number => v !== null);
  const group = (key: (j: JobView) => string | null) => {
    const m = new Map<string, { n: number; done: number; failed: number; cost: number; render: number[] }>();
    for (const j of jobs) {
      const k = key(j) ?? "—"; const g = m.get(k) ?? { n: 0, done: 0, failed: 0, cost: 0, render: [] };
      g.n++; if (j.status === "done") g.done++; if (j.status === "failed") g.failed++; g.cost += j.cost.total + j.feeMicros;
      if (j.renderSeconds !== null) g.render.push(j.renderSeconds);
      m.set(k, g);
    }
    return [...m.entries()].map(([k, g]) => ({ key: k, ...g, failureRate: ratio(g.failed, g.done + g.failed), avgCost: g.cost / g.n, p50: percentile(g.render, 0.5) })).sort((a, b) => b.n - a.n);
  };
  return {
    bks, series: bks.map((b) => ({ bucket: b, ...by.get(b.key)!, failureRate: ratio(by.get(b.key)!.failed, by.get(b.key)!.done + by.get(b.key)!.failed) })),
    renderP50: percentile(render, 0.5), renderP95: percentile(render, 0.95), analyseP50: percentile(analyse, 0.5), analyseP95: percentile(analyse, 0.95),
    byExercise: group((j) => j.exerciseId), byStyle: group((j) => j.style),
    counts: { total: jobs.length, done: jobs.filter((j) => j.status === "done").length, failed: jobs.filter((j) => j.status === "failed").length, rejected: jobs.filter((j) => j.status === "rejected").length },
  };
}

/** Full cost per video = Claude + compute + storage/egress + the Stripe fee of the Reel that paid for it. */
export function costStats(jobs: JobView[], r: Range) {
  const done = jobs.filter((j) => j.status === "done" && j.usage);
  const bks = buckets(r);
  const by = new Map(bks.map((b) => [b.key, { n: 0, claude: 0, compute: 0, storage: 0, fee: 0 }]));
  for (const j of done) {
    const b = by.get(keyOf(j.createdAt, r.group)); if (!b) continue;
    b.n++; b.claude += j.cost.claude; b.compute += j.cost.compute; b.storage += j.cost.storage; b.fee += j.feeMicros;
  }
  const full = done.map((j) => j.cost.total + j.feeMicros);
  const wasted = jobs.filter((j) => j.status !== "done" && j.usage).reduce((a, j) => a + j.cost.total, 0); // checks and failed renders
  return {
    bks, series: bks.map((b) => { const v = by.get(b.key)!; const n = v.n || 1; return { bucket: b, n: v.n, claude: v.claude / n, compute: v.compute / n, storage: v.storage / n, fee: v.fee / n }; }),
    avg: mean(full), p50: percentile(full, 0.5), p95: percentile(full, 0.95), max: full.length ? Math.max(...full) : null, full,
    avgParts: { claude: mean(done.map((j) => j.cost.claude)), compute: mean(done.map((j) => j.cost.compute)), storage: mean(done.map((j) => j.cost.storage)), fee: mean(done.map((j) => j.feeMicros)) },
    wasted, top: [...done].sort((a, b) => b.cost.total + b.feeMicros - (a.cost.total + a.feeMicros)).slice(0, 15),
  };
}

/** Reels granted, used, given back and outstanding, by source. */
export async function creditSummary() {
  const rows = await db.select({ source: s.creditLots.source, credits: sql<number>`sum(${s.creditLots.credits})::int`, remaining: sql<number>`sum(${s.creditLots.remaining})::int`,
    value: sql<number>`sum(${s.creditLots.remaining}::bigint * ${s.creditLots.unitRevenueMicros})::float8` }).from(s.creditLots).groupBy(s.creditLots.source);
  const users = (await db.select({ n: sql<number>`count(distinct ${s.creditLots.userId})::int` }).from(s.creditLots).where(gt(s.creditLots.remaining, 0)))[0].n;
  return { bySource: rows, usersWithReels: users };
}

export const lotsFor = (userId: string) => db.select().from(s.creditLots).where(and(eq(s.creditLots.userId, userId))).orderBy(s.creditLots.createdAt);
