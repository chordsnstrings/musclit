import { describe, expect, it } from "vitest";
import { buckets, fixedIn, jobCost, liabilityAt, parseRange, pnl, priceAt, type Prices, type Usage } from "./core";

const prices: Prices = {
  models: [
    { model: "claude-haiku-5-5", inputPerMtokMicros: 100_000, outputPerMtokMicros: 500_000, effectiveFrom: "2026-01-01" },
    { model: "claude-haiku-5-5", inputPerMtokMicros: 200_000, outputPerMtokMicros: 1_000_000, effectiveFrom: "2026-12-01" },
  ],
  infra: [
    { kind: "cpu_hour", rateMicros: 16_670, effectiveFrom: "2026-01-01" },
    { kind: "storage_gb_month", rateMicros: 20_000, effectiveFrom: "2026-01-01" },
    { kind: "egress_gb", rateMicros: 10_000, effectiveFrom: "2026-01-01" },
  ],
};
const usage: Usage = { model: "claude-haiku-5-5", inputTokens: 1_000_000, outputTokens: 100_000, fallbackModel: null, fallbackInputTokens: 0, fallbackOutputTokens: 0,
  analyseCpuS: 1800, previewCpuS: 0, renderCpuS: 1800, uploadBytes: 1e9, workBytes: 0, outputBytes: 2e9, downloads: 2 };

describe("dated prices", () => {
  it("uses the price in force on the job's date", () => {
    const m = (r: { model: string }) => r.model === "claude-haiku-5-5";
    expect(priceAt(prices.models, new Date("2026-11-30"), m)?.inputPerMtokMicros).toBe(100_000);
    expect(priceAt(prices.models, new Date("2026-12-02"), m)?.inputPerMtokMicros).toBe(200_000);
    expect(priceAt(prices.models, new Date("2025-06-01"), m)).toBeNull();
  });
  it("prices a video: tokens, CPU-hours, storage for 7 days and egress per download", () => {
    const c = jobCost(usage, new Date("2026-11-30"), prices);
    expect(c.claude).toBeCloseTo(100_000 + 50_000);        // 1M in + 0.1M out
    expect(c.compute).toBeCloseTo(16_670);                   // 1 CPU-hour
    expect(c.storage).toBeCloseTo(3 * (7 / 30) * 20_000 + 2 * 2 * 10_000);
    expect(c.total).toBeCloseTo(c.claude + c.compute + c.storage);
  });
});

describe("ranges and fixed costs", () => {
  it("buckets a 30-day range by day and spreads monthly fixed costs by day", () => {
    const r = parseRange({ range: "30d" }, new Date("2026-11-30T12:00:00Z"));
    expect(r.group).toBe("day");
    expect(buckets(r)).toHaveLength(30);
    const nov = [{ month: "2026-11", amountCents: 3000 }];
    expect(fixedIn(new Date("2026-11-01"), new Date("2026-12-01"), nov)).toBeCloseTo(30_000_000);
    expect(fixedIn(new Date("2026-11-01"), new Date("2026-11-02"), nov)).toBeCloseTo(1_000_000);
  });
});

describe("P&L", () => {
  const r = parseRange({ from: "2026-11-01", to: "2026-11-30", group: "month" });
  const bks = buckets(r);
  const d = {
    // a $135 batch (90 Reels) with $6.75 VAT on top and a $4.21 fee; 10 Reels used; later a refund of $50 for 30 unused
    purchases: [{ id: "p1", userId: "u", kind: "batch", amountCents: 14175, taxCents: 675, feeCents: 421, credits: 90, paidAt: new Date("2026-11-02") }],
    refunds: [{ purchaseId: "p1", amountCents: 5000, taxCents: 0, creditsRemoved: 30, refundedAt: new Date("2026-11-20"), unitRevenueMicros: 1_500_000 }],
    events: [
      { kind: "grant", delta: 90, createdAt: new Date("2026-11-02"), unitRevenueMicros: 1_500_000, unitFeeMicros: 46_778, jobId: null },
      ...Array.from({ length: 10 }, (_, i) => ({ kind: "spend", delta: -1, createdAt: new Date(`2026-11-${10 + i}`), unitRevenueMicros: 1_500_000, unitFeeMicros: 46_778, jobId: `j${i}` })),
      { kind: "render_refund", delta: 1, createdAt: new Date("2026-11-15"), unitRevenueMicros: 1_500_000, unitFeeMicros: 46_778, jobId: "j5" },
      { kind: "purchase_refund", delta: -30, createdAt: new Date("2026-11-20"), unitRevenueMicros: 1_500_000, unitFeeMicros: 46_778, jobId: null },
    ],
    jobs: [{ id: "j0", createdAt: new Date("2026-11-10"), status: "done", cost: { claude: 1000, compute: 2000, storage: 500, total: 3500 } }],
    fixed: [{ month: "2026-11", amountCents: 2900 }],
  };
  const { total } = pnl(bks, "month", d);
  it("cash: net of VAT and refunds, fees when charged", () => {
    expect(total.gross).toBe(141_750_000);
    expect(total.netCash).toBe(141_750_000 - 6_750_000 - 50_000_000);
    expect(total.feesCash).toBe(4_210_000);
  });
  it("earned: revenue only for Reels used (a failed render gives its Reel back)", () => {
    expect(total.reelsUsed).toBe(9);
    expect(total.earned).toBe(9 * 1_500_000);
    expect(total.refundsEarned).toBe(5_000_000); // $50 refunded, $45 of it was for unused Reels
    expect(total.earnedProfit).toBeCloseTo(13_500_000 - 5_000_000 - 9 * 46_778 - 3500 - 29_000_000);
  });
  it("liability: unused Reels at their net price", () => {
    const l = liabilityAt(d.events, new Date("2026-12-01"));
    expect(l.reels).toBe(90 - 10 + 1 - 30);
    expect(l.value).toBe(51 * 1_500_000);
  });
});
