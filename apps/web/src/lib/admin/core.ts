/**
 * Admin maths, pure (no database): ranges and buckets, dated prices, cost per video, P&L (cash and earned), liability.
 * Money is in micros (1 USD = 1,000,000) so per-video costs of a fraction of a cent stay exact. docs/PLAN.md §9, D57.
 */
export const MICROS = 1_000_000;
export const centsToMicros = (c: number) => c * 10_000;

// ---------------------------------------------------------------- ranges
export type Group = "day" | "week" | "month";
export type Range = { from: Date; to: Date; group: Group; preset: string };
export const PRESETS = ["7d", "30d", "90d", "mtd", "ytd", "12m"] as const;

const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export function parseRange(sp: Record<string, string | undefined>, now = new Date()): Range {
  const preset = sp.range && (PRESETS as readonly string[]).includes(sp.range) ? sp.range : sp.from ? "custom" : "30d";
  const end = addDays(startOfDay(now), 1); // exclusive: up to the end of today (UTC)
  let from: Date;
  let to = end;
  switch (preset) {
    case "7d": from = addDays(end, -7); break;
    case "90d": from = addDays(end, -90); break;
    case "mtd": from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)); break;
    case "ytd": from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1)); break;
    case "12m": from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1)); break;
    case "custom": {
      from = startOfDay(new Date(sp.from!));
      to = sp.to ? addDays(startOfDay(new Date(sp.to)), 1) : end;
      if (isNaN(from.getTime()) || isNaN(to.getTime()) || to <= from) { from = addDays(end, -30); to = end; }
      break;
    }
    default: from = addDays(end, -30);
  }
  const days = (to.getTime() - from.getTime()) / 86_400_000;
  const group: Group = sp.group === "day" || sp.group === "week" || sp.group === "month" ? sp.group : days <= 31 ? "day" : days <= 120 ? "week" : "month";
  return { from, to, group, preset };
}

export type Bucket = { key: string; start: Date; end: Date; label: string };

export function bucketStart(d: Date, group: Group): Date {
  const s = startOfDay(d);
  if (group === "day") return s;
  if (group === "week") return addDays(s, -((s.getUTCDay() + 6) % 7)); // Monday
  return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1));
}

function nextBucket(d: Date, group: Group): Date {
  if (group === "day") return addDays(d, 1);
  if (group === "week") return addDays(d, 7);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function bucketLabel(d: Date, group: Group): string {
  if (group === "month") return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function buckets(r: Range): Bucket[] {
  const out: Bucket[] = [];
  for (let s = bucketStart(r.from, r.group); s < r.to; s = nextBucket(s, r.group)) {
    const start = s < r.from ? r.from : s;
    const end = nextBucket(s, r.group) > r.to ? r.to : nextBucket(s, r.group);
    out.push({ key: s.toISOString().slice(0, 10), start, end, label: bucketLabel(s, r.group) });
  }
  return out;
}

export const keyOf = (d: Date, group: Group) => bucketStart(d, group).toISOString().slice(0, 10);
export const inRange = (d: Date, r: { from: Date; to: Date }) => d >= r.from && d < r.to;

// ---------------------------------------------------------------- prices and cost per video
export type ModelPrice = { model: string; inputPerMtokMicros: number; outputPerMtokMicros: number; effectiveFrom: string };
export type InfraRate = { kind: "cpu_hour" | "storage_gb_month" | "egress_gb"; rateMicros: number; effectiveFrom: string };
export type Prices = { models: ModelPrice[]; infra: InfraRate[] };

/** The price in force on a date: the latest row whose effective date is on or before it. */
export function priceAt<T extends { effectiveFrom: string }>(rows: T[], on: Date, match: (r: T) => boolean): T | null {
  const day = on.toISOString().slice(0, 10);
  let best: T | null = null;
  for (const r of rows) if (match(r) && r.effectiveFrom <= day && (!best || r.effectiveFrom > best.effectiveFrom)) best = r;
  return best;
}

export type Usage = {
  model: string | null; inputTokens: number; outputTokens: number;
  fallbackModel: string | null; fallbackInputTokens: number; fallbackOutputTokens: number;
  analyseCpuS: number; previewCpuS: number; renderCpuS: number;
  uploadBytes: number; workBytes: number; outputBytes: number; downloads: number;
};
export type Cost = { claude: number; compute: number; storage: number; total: number }; // micros
export const ZERO_COST: Cost = { claude: 0, compute: 0, storage: 0, total: 0 };

const KEPT_DAYS = 7; // uploads, working files and renders are deleted after 7 days

export function jobCost(u: Usage, on: Date, p: Prices): Cost {
  const tok = (model: string | null, inp: number, out: number) => {
    if (!model || (!inp && !out)) return 0;
    const pr = priceAt(p.models, on, (r) => r.model === model);
    return pr ? (inp * pr.inputPerMtokMicros + out * pr.outputPerMtokMicros) / 1e6 : 0;
  };
  const rate = (k: InfraRate["kind"]) => priceAt(p.infra, on, (r) => r.kind === k)?.rateMicros ?? 0;
  const claude = tok(u.model, u.inputTokens, u.outputTokens) + tok(u.fallbackModel, u.fallbackInputTokens, u.fallbackOutputTokens);
  const compute = ((u.analyseCpuS + u.previewCpuS + u.renderCpuS) / 3600) * rate("cpu_hour");
  const gbKept = (u.uploadBytes + u.workBytes + u.outputBytes) / 1e9;
  const storage = gbKept * (KEPT_DAYS / 30) * rate("storage_gb_month") + (u.outputBytes / 1e9) * Math.max(1, u.downloads) * rate("egress_gb");
  return { claude, compute, storage, total: claude + compute + storage };
}

export const addCost = (a: Cost, b: Cost): Cost => ({ claude: a.claude + b.claude, compute: a.compute + b.compute, storage: a.storage + b.storage, total: a.total + b.total });

// ---------------------------------------------------------------- P&L
export type PurchaseRow = { id: string; userId: string; kind: string; amountCents: number; taxCents: number; feeCents: number; credits: number; paidAt: Date };
export type RefundRow = { purchaseId: string; amountCents: number; taxCents: number; creditsRemoved: number; refundedAt: Date; unitRevenueMicros: number };
/** A ledger row with its lot's unit values. */
export type EventRow = { kind: string; delta: number; createdAt: Date; unitRevenueMicros: number; unitFeeMicros: number; jobId: string | null };
export type JobRow = { id: string; createdAt: Date; status: string; cost: Cost };
export type FixedRow = { month: string; amountCents: number };

export type PnlLine = {
  // cash view
  gross: number; vat: number; refunds: number; netCash: number; feesCash: number;
  // earned view
  earned: number; refundsEarned: number; feesEarned: number;
  // shared
  claude: number; compute: number; storage: number; variable: number; fixed: number;
  cashGrossProfit: number; cashProfit: number; earnedGrossProfit: number; earnedProfit: number;
  reelsSold: number; reelsUsed: number; videos: number;
};
const zeroLine = (): PnlLine => ({ gross: 0, vat: 0, refunds: 0, netCash: 0, feesCash: 0, earned: 0, refundsEarned: 0, feesEarned: 0, claude: 0, compute: 0, storage: 0, variable: 0, fixed: 0, cashGrossProfit: 0, cashProfit: 0, earnedGrossProfit: 0, earnedProfit: 0, reelsSold: 0, reelsUsed: 0, videos: 0 });

function daysInMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Fixed costs are entered per month and spread evenly over its days, so day and week views still add up. */
export function fixedIn(start: Date, end: Date, fixed: FixedRow[]): number {
  let total = 0;
  for (let d = startOfDay(start); d < end; d = addDays(d, 1)) {
    const month = d.toISOString().slice(0, 7);
    for (const f of fixed) if (f.month === month) total += centsToMicros(f.amountCents) / daysInMonth(month);
  }
  return total;
}

/**
 * Cash view: money in when paid (net of VAT), refunds when refunded, Stripe fees when charged.
 * Earned view: revenue when a Reel is used (the lot's net price per Reel); fees spread the same way; a refund only
 * reduces earned revenue for the part that paid for Reels already used.
 * Both views: per-video costs (Claude, compute, storage) when the video was made, failed ones included; fixed costs by day.
 */
export function pnl(bks: Bucket[], group: Group, d: { purchases: PurchaseRow[]; refunds: RefundRow[]; events: EventRow[]; jobs: JobRow[]; fixed: FixedRow[] }) {
  const lines = new Map(bks.map((b) => [b.key, zeroLine()]));
  const at = (date: Date) => lines.get(keyOf(date, group));
  for (const p of d.purchases) {
    const l = at(p.paidAt); if (!l) continue;
    l.gross += centsToMicros(p.amountCents); l.vat += centsToMicros(p.taxCents); l.feesCash += centsToMicros(p.feeCents); l.reelsSold += p.credits;
  }
  for (const r of d.refunds) {
    const l = at(r.refundedAt); if (!l) continue;
    const net = centsToMicros(r.amountCents - r.taxCents);
    l.refunds += net;
    l.refundsEarned += Math.max(0, net - r.creditsRemoved * r.unitRevenueMicros); // the part for Reels already used
  }
  for (const e of d.events) {
    const l = at(e.createdAt); if (!l) continue;
    if (e.kind === "spend") { l.earned += e.unitRevenueMicros; l.feesEarned += e.unitFeeMicros; l.reelsUsed += 1; }
    if (e.kind === "render_refund") { l.earned -= e.unitRevenueMicros; l.feesEarned -= e.unitFeeMicros; l.reelsUsed -= 1; }
  }
  for (const j of d.jobs) {
    const l = at(j.createdAt); if (!l) continue;
    l.claude += j.cost.claude; l.compute += j.cost.compute; l.storage += j.cost.storage;
    if (j.status === "done") l.videos += 1;
  }
  for (const b of bks) {
    const l = lines.get(b.key)!;
    l.fixed = fixedIn(b.start, b.end, d.fixed);
    l.variable = l.claude + l.compute + l.storage;
    l.netCash = l.gross - l.vat - l.refunds;
    l.cashGrossProfit = l.netCash - l.feesCash - l.variable;
    l.cashProfit = l.cashGrossProfit - l.fixed;
    l.earnedGrossProfit = l.earned - l.refundsEarned - l.feesEarned - l.variable;
    l.earnedProfit = l.earnedGrossProfit - l.fixed;
  }
  const total = zeroLine();
  for (const l of lines.values()) for (const k of Object.keys(total) as (keyof PnlLine)[]) total[k] += l[k];
  return { lines: bks.map((b) => ({ bucket: b, ...lines.get(b.key)! })), total };
}

/** Unused Reels at a moment: count and value at their net price (deferred revenue: a liability, not income). */
export function liabilityAt(events: (EventRow & { createdAt: Date })[], at: Date) {
  let reels = 0, value = 0;
  for (const e of events) if (e.createdAt < at) { reels += e.delta; value += e.delta * e.unitRevenueMicros; }
  return { reels, value };
}

// ---------------------------------------------------------------- small stats
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
export const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
export const ratio = (a: number, b: number) => (b ? a / b : null);
