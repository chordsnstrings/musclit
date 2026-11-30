import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, schema as s } from "@musclit/db";
import { eq } from "drizzle-orm";
import { releaseReel, reelsLeft, spendReel } from "./ledger";

// Integration test against the local database (skipped when DATABASE_URL isn't set): the real spend/release functions.
const run = process.env.DATABASE_URL ? describe : describe.skip;
const uid = `test_${randomUUID()}`;
const lots = { batch: randomUUID(), monthly: randomUUID() };
const jobs = [randomUUID(), randomUUID()];

run("ledger", () => {
  beforeAll(async () => {
    await db.insert(s.user).values({ id: uid, name: "Ledger test", email: `${uid}@example.test`, emailVerified: true });
    await db.insert(s.creditLots).values([
      { id: lots.batch, userId: uid, source: "batch", credits: 2, remaining: 2, unitRevenueMicros: 1_500_000, createdAt: new Date("2026-01-01") },
      { id: lots.monthly, userId: uid, source: "monthly", credits: 1, remaining: 1, unitRevenueMicros: 1_999_000, createdAt: new Date("2026-02-01") },
    ]);
    await db.insert(s.jobs).values(jobs.map((id) => ({ id, userId: uid, status: "review" as const })));
  });
  afterAll(async () => {
    await db.delete(s.creditEvents).where(eq(s.creditEvents.userId, uid));
    await db.delete(s.creditLots).where(eq(s.creditLots.userId, uid));
    await db.delete(s.user).where(eq(s.user.id, uid)); // jobs cascade
  });

  it("spends monthly Reels first, even when an older lot has some", async () => {
    expect(await spendReel(uid, jobs[0])).toBe(true);
    const [m] = await db.select().from(s.creditLots).where(eq(s.creditLots.id, lots.monthly));
    expect(m.remaining).toBe(0);
    expect(await reelsLeft(uid)).toBe(2);
  });

  it("a failed render gives its Reel back exactly once", async () => {
    expect(await releaseReel(jobs[0])).toBe(true);
    expect(await releaseReel(jobs[0])).toBe(false);
    expect(await reelsLeft(uid)).toBe(3);
  });

  it("can't spend what isn't there, and two spends at once never take the same Reel", async () => {
    const results = await Promise.all([spendReel(uid, jobs[1]), spendReel(uid, jobs[1]), spendReel(uid, jobs[1]), spendReel(uid, jobs[1])]);
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(await reelsLeft(uid)).toBe(0);
    expect(await spendReel(uid, jobs[1])).toBe(false);
  });
});
