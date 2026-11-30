import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@musclit/db";
import { buckets, keyOf, type Range } from "./core";

// Marketing funnel (D62): page views → sign-ups → verified → first upload → first Reel → paid,
// split by first-touch landing page, source and the button that led to sign-up.
export type SignupRow = {
  id: string; email: string; createdAt: Date; verified: boolean; landing: string | null; referrer: string | null;
  utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; cta: string | null;
  uploaded: boolean; made: boolean; paid: boolean;
};
export type Stage = "signups" | "verified" | "uploaded" | "made" | "paid";
export type GroupRow = { key: string } & Record<Stage, number>;

export const sourceOf = (s: Pick<SignupRow, "utmSource" | "referrer" | "landing">) =>
  s.utmSource || s.referrer || (s.landing ? "direct" : "unknown (no first-touch cookie)");

export async function loadSignups(r: Range): Promise<SignupRow[]> {
  const res = await db.execute(sql`
    select u.id, u.email, u.created_at as "createdAt", u.email_verified as verified,
      s.landing, s.referrer, s.utm_source as "utmSource", s.utm_medium as "utmMedium", s.utm_campaign as "utmCampaign", s.cta,
      exists(select 1 from jobs j where j.user_id = u.id and j.status <> 'created') as uploaded,
      exists(select 1 from jobs j where j.user_id = u.id and j.status = 'done') as made,
      exists(select 1 from purchases p where p.user_id = u.id) as paid
    from "user" u left join signup_sources s on s.user_id = u.id
    where u.created_at >= ${r.from} and u.created_at < ${r.to} and u.role <> 'admin'
    order by u.created_at desc`);
  return (res.rows as SignupRow[]).map((x) => ({ ...x, createdAt: new Date(x.createdAt) }));
}

function group(rows: SignupRow[], key: (r: SignupRow) => string): GroupRow[] {
  const m = new Map<string, GroupRow>();
  for (const r of rows) {
    const k = key(r);
    const g = m.get(k) ?? { key: k, signups: 0, verified: 0, uploaded: 0, made: 0, paid: 0 };
    g.signups++; if (r.verified) g.verified++; if (r.uploaded) g.uploaded++; if (r.made) g.made++; if (r.paid) g.paid++;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.paid - a.paid || b.signups - a.signups);
}

export async function funnel(r: Range) {
  const from = r.from.toISOString().slice(0, 10), to = r.to.toISOString().slice(0, 10);
  const [signups, viewRows] = await Promise.all([
    loadSignups(r),
    db.execute(sql`select day::text as day, path, views from page_views where day >= ${from}::date and day < ${to}::date`),
  ]);
  const views = viewRows.rows as { day: string; path: string; views: number }[];
  const byPath = new Map<string, number>();
  for (const v of views) byPath.set(v.path, (byPath.get(v.path) ?? 0) + Number(v.views));
  const landed = group(signups, (s) => s.landing ?? "unknown");
  const pages = [...byPath.entries()].map(([path, n]) => ({ path, views: n, signups: landed.find((g) => g.key === path)?.signups ?? 0 }))
    .sort((a, b) => b.views - a.views);
  const bs = buckets(r);
  const series = bs.map((b) => ({
    bucket: b,
    views: views.filter((v) => keyOf(new Date(`${v.day}T00:00:00Z`), r.group) === b.key).reduce((a, v) => a + Number(v.views), 0),
    signups: signups.filter((s) => keyOf(s.createdAt, r.group) === b.key).length,
  }));
  const total = group(signups, () => "all")[0] ?? { key: "all", signups: 0, verified: 0, uploaded: 0, made: 0, paid: 0 };
  return {
    totalViews: views.reduce((a, v) => a + Number(v.views), 0), total, series, pages, signups,
    byLanding: landed, bySource: group(signups, sourceOf), byCta: group(signups, (s) => s.cta ?? "none"),
    byCampaign: group(signups.filter((s) => s.utmCampaign), (s) => s.utmCampaign!),
  };
}
