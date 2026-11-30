import { desc } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { fail } from "@/lib/api";
import { audit } from "@/lib/admin/audit";
import { buckets, parseRange, pnl, type PnlLine } from "@/lib/admin/core";
import { toCsv, type Col } from "@/lib/admin/csv";
import { loadEvents, loadJobs, loadPnl, loadPurchases } from "@/lib/admin/data";
import { adminFromRequest } from "@/lib/admin/guard";
import { customers, subscribers } from "@/lib/admin/views";
import { loadSignups, sourceOf } from "@/lib/admin/funnel";

const usd = (micros: number) => (micros / 1e6).toFixed(6).replace(/0{1,4}$/, "");
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : "");

/** CSV for every admin table, same numbers as the pages. Each export is written to the audit log. */
export async function GET(req: Request, { params }: { params: Promise<{ table: string }> }) {
  const me = await adminFromRequest(req);
  if (!me) return fail(404, "Not found.");
  const { table } = await params;
  const sp = Object.fromEntries(new URL(req.url).searchParams) as Record<string, string>;
  const r = parseRange(sp);
  let csv: string;
  switch (table) {
    case "pnl": {
      const { lines, total } = pnl(buckets(r), r.group, await loadPnl(r));
      const cols: Col<PnlLine & { label: string }>[] = [
        { label: "period", value: (l) => l.label },
        ...(["gross", "vat", "refunds", "netCash", "feesCash", "earned", "refundsEarned", "feesEarned", "claude", "compute", "storage", "variable", "fixed",
          "cashGrossProfit", "cashProfit", "earnedGrossProfit", "earnedProfit"] as const).map((k) => ({ label: `${k}_usd`, value: (l: PnlLine) => usd(l[k]) })),
        { label: "reels_sold", value: (l) => l.reelsSold }, { label: "reels_used", value: (l) => l.reelsUsed }, { label: "videos", value: (l) => l.videos },
      ];
      csv = toCsv(cols, [...lines.map((l) => ({ ...l, label: l.bucket.key })), { ...total, label: "total" }]);
      break;
    }
    case "videos":
    case "costs": {
      const jobs = await loadJobs({ range: r });
      csv = toCsv([
        { label: "id", value: (j) => j.id }, { label: "created_at", value: (j) => iso(j.createdAt) }, { label: "status", value: (j) => j.status },
        { label: "customer", value: (j) => j.email }, { label: "exercise", value: (j) => j.exerciseId }, { label: "name", value: (j) => j.name },
        { label: "style", value: (j) => j.style }, { label: "plan_source", value: (j) => j.planSource }, { label: "error", value: (j) => j.errorCode },
        { label: "analyse_s", value: (j) => j.analyseSeconds }, { label: "render_s", value: (j) => j.renderSeconds },
        { label: "model", value: (j) => j.usage?.model }, { label: "input_tokens", value: (j) => j.usage?.inputTokens }, { label: "output_tokens", value: (j) => j.usage?.outputTokens },
        { label: "fallback_model", value: (j) => j.usage?.fallbackModel }, { label: "cpu_s", value: (j) => (j.usage ? j.usage.analyseCpuS + j.usage.previewCpuS + j.usage.renderCpuS : null) },
        { label: "claude_usd", value: (j) => usd(j.cost.claude) }, { label: "compute_usd", value: (j) => usd(j.cost.compute) }, { label: "storage_usd", value: (j) => usd(j.cost.storage) },
        { label: "stripe_fee_usd", value: (j) => usd(j.feeMicros) }, { label: "total_cost_usd", value: (j) => usd(j.cost.total + j.feeMicros) }, { label: "revenue_usd", value: (j) => usd(j.revenueMicros) },
      ], jobs);
      break;
    }
    case "purchases":
      csv = toCsv([
        { label: "id", value: (x) => x.p.id }, { label: "paid_at", value: (x) => iso(x.p.paidAt) }, { label: "customer", value: (x) => x.email }, { label: "kind", value: (x) => x.p.kind },
        { label: "reels", value: (x) => x.p.credits }, { label: "amount_usd", value: (x) => (x.p.amountCents / 100).toFixed(2) }, { label: "vat_usd", value: (x) => (x.p.taxCents / 100).toFixed(2) },
        { label: "stripe_fee_usd", value: (x) => (x.p.feeCents / 100).toFixed(2) }, { label: "stripe_object", value: (x) => x.p.stripeObjectId },
      ], await loadPurchases(r));
      break;
    case "customers":
      csv = toCsv([
        { label: "customer", value: (c) => c.email }, { label: "joined", value: (c) => iso(c.joined) }, { label: "first_paid", value: (c) => iso(c.firstPaid) },
        { label: "purchases", value: (c) => c.purchases }, { label: "lifetime_value_usd", value: (c) => usd(c.netPaid) }, { label: "stripe_fees_usd", value: (c) => usd(c.fees) },
        { label: "video_cost_usd", value: (c) => usd(c.cost) }, { label: "margin_usd", value: (c) => usd(c.margin) }, { label: "reels_bought", value: (c) => c.reelsBought },
        { label: "reels_used", value: (c) => c.reelsUsed }, { label: "reels_left", value: (c) => c.reelsLeft }, { label: "owed_usd", value: (c) => usd(c.liability) }, { label: "plan", value: (c) => c.plan },
      ], (await customers()).filter((c) => c.purchases > 0));
      break;
    case "subscribers":
      csv = toCsv([
        { label: "customer", value: (x) => x.email }, { label: "status", value: (x) => x.sub.status }, { label: "started", value: (x) => iso(x.sub.startedAt) },
        { label: "cancelled", value: (x) => iso(x.sub.canceledAt) }, { label: "price_usd", value: (x) => (x.sub.priceCents / 100).toFixed(2) },
      ], (await subscribers(r)).subs);
      break;
    case "ledger":
      csv = toCsv([
        { label: "id", value: (e) => e.id }, { label: "created_at", value: (e) => iso(e.createdAt) }, { label: "customer", value: (e) => e.email }, { label: "kind", value: (e) => e.kind },
        { label: "reels", value: (e) => e.delta }, { label: "source", value: (e) => e.source }, { label: "unit_revenue_usd", value: (e) => usd(e.unitRevenueMicros) },
        { label: "job", value: (e) => e.jobId }, { label: "note", value: (e) => e.note },
      ], await loadEvents());
      break;
    case "funnel":
      csv = toCsv([
        { label: "created_at", value: (s) => iso(s.createdAt) }, { label: "email", value: (s) => s.email }, { label: "verified", value: (s) => (s.verified ? "yes" : "no") },
        { label: "landing", value: (s) => s.landing }, { label: "source", value: (s) => sourceOf(s) }, { label: "referrer", value: (s) => s.referrer },
        { label: "utm_source", value: (s) => s.utmSource }, { label: "utm_medium", value: (s) => s.utmMedium }, { label: "utm_campaign", value: (s) => s.utmCampaign },
        { label: "cta", value: (s) => s.cta }, { label: "uploaded", value: (s) => (s.uploaded ? "yes" : "no") }, { label: "made_reel", value: (s) => (s.made ? "yes" : "no") }, { label: "paid", value: (s) => (s.paid ? "yes" : "no") },
      ], await loadSignups(r));
      break;
    case "audit":
      csv = toCsv([
        { label: "created_at", value: (a) => iso(a.createdAt) }, { label: "who", value: (a) => a.actorEmail }, { label: "action", value: (a) => a.action },
        { label: "target", value: (a) => a.target }, { label: "details", value: (a) => (a.details ? JSON.stringify(a.details) : "") }, { label: "ip", value: (a) => a.ip },
      ], await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)));
      break;
    default:
      return fail(404, "Unknown table.");
  }
  await audit(me, "export", table, { range: sp });
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="musclit-${table}-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
