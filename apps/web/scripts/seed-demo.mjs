// Demo data for /admin (development only): 120 days of customers, purchases, plans, refunds, Reels used and videos with
// usage, so every admin view has something to show. Demo accounts use @demo.musclit.test and can be removed with --reset.
//   node apps/web/scripts/seed-demo.mjs          (adds demo data, replacing earlier demo data)
//   node apps/web/scripts/seed-demo.mjs --reset  (removes demo data only)
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) {
  for (const line of readFileSync(path.join(here, "../.env.local"), "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
const url = process.env.DATABASE_URL ?? "";
if (process.env.NODE_ENV === "production" || !/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Refusing: demo data is for a local development database only.");
  process.exit(1);
}
const DOMAIN = "@demo.musclit.test";
const client = new pg.Client({ connectionString: url });
await client.connect();
const q = (sql, params) => client.query(sql, params);

async function reset() {
  const ids = `(select id from "user" where email like '%${DOMAIN}')`;
  await q(`delete from credit_events where user_id in ${ids}`);
  await q(`delete from refunds where purchase_id in (select id from purchases where user_id in ${ids})`);
  await q(`delete from credit_lots where user_id in ${ids}`);
  await q(`delete from purchases where user_id in ${ids}`);
  await q(`delete from subscriptions where user_id in ${ids}`);
  await q(`delete from webhook_events where id like 'evt_demo_%'`);
  await q(`delete from fixed_costs where label like '[demo]%' or label = 'E2E test cost'`);
  await q(`delete from "user" where email like '%${DOMAIN}'`); // jobs and usage cascade
}

// deterministic randomness so screenshots are repeatable
let seed = 20261130;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + rnd() * (b - a);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const DAY = 86_400_000;
const now = Date.now();
const start = now - 120 * DAY;
const EXERCISES = ["deadlift", "squat", "kettlebell_swing", "kettlebell_snatch", "overhead_press", "clean_and_jerk", "pull_up", "lat_pulldown", "push_up", "bench_press", "lunge", "biceps_curl"];
const STYLES = ["clean_lab", "bold_sport", "archive", "dark_minimal", "body_map", "form_coach", "caption_pop", "scoreboard"];
const fee = (cents) => Math.round(cents * 0.029 + 30); // Stripe card fee: 2.9% + 30c

const stats = { users: 0, purchases: 0, jobs: 0, events: 0 };

async function user(i, joined) {
  const id = randomUUID();
  await q(`insert into "user" (id, name, email, email_verified, created_at, updated_at, role, guide_ack_at) values ($1,$2,$3,true,$4,$4,'user',$4)`,
    [id, `Demo ${i}`, `trainer${String(i).padStart(2, "0")}${DOMAIN}`, new Date(joined)]);
  stats.users++;
  return id;
}

async function purchase(userId, kind, at, uae) {
  const base = { single: 200, batch: 13500, plan: 1999 }[kind];
  const credits = { single: 1, batch: 90, plan: 10 }[kind];
  const tax = uae ? Math.round(base * 0.05) : 0;
  const amount = base + tax;
  const id = `pur_demo_${randomUUID().slice(0, 12)}`;
  await q(`insert into purchases (id, user_id, kind, stripe_object_id, amount_cents, tax_cents, fee_cents, credits, paid_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, userId, kind, `cs_demo_${randomUUID().slice(0, 14)}`, amount, tax, fee(amount), credits, new Date(at)]);
  const lot = randomUUID();
  await q(`insert into credit_lots (id, user_id, purchase_id, source, credits, remaining, unit_revenue_micros, unit_fee_micros, created_at) values ($1,$2,$3,$4,$5,$5,$6,$7,$8)`,
    [lot, userId, id, kind === "plan" ? "monthly" : kind, credits, Math.round((base * 10_000) / credits), Math.round((fee(amount) * 10_000) / credits), new Date(at)]);
  await event(userId, lot, null, "grant", credits, at, `evt_demo_${randomUUID().slice(0, 10)}`);
  stats.purchases++;
  return { id, lot, credits, amount, tax, at };
}

async function event(userId, lotId, jobId, kind, delta, at, stripeEventId = null, note = null) {
  await q(`insert into credit_events (id, user_id, lot_id, job_id, kind, delta, stripe_event_id, note, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [randomUUID(), userId, lotId, jobId, kind, delta, stripeEventId, note, new Date(at)]);
  stats.events++;
}

async function job(userId, at, status, opts = {}) {
  const id = randomUUID();
  const exercise = opts.exercise ?? pick(EXERCISES);
  const style = pick(STYLES);
  const name = exercise.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  const made = status === "done" || status === "failed";
  await q(`insert into jobs (id, user_id, status, progress, exercise_id, input_key, input_bytes, plan, plan_source, review, choices, output_key, error_code, created_at, updated_at, rendered_at)
           values ($1,$2,$3,100,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$14)`,
    [id, userId, status, exercise, `uploads/${userId}/${id}.mp4`, Math.round(between(25e6, 140e6)),
     JSON.stringify({ display_name: name, caption: `${name}: see the muscles doing the work.`, hashtags: ["#FormCheck"], muscles: [] }),
     rnd() < 0.85 ? "ai:claude-haiku-5-5" : "catalogue",
     JSON.stringify({ verdict: status === "rejected" ? "fail" : "pass", checks: status === "rejected" ? [{ level: "fail", code: "foreshortened", message: "You're facing the camera for most of the video." }] : [] }),
     made ? JSON.stringify({ name, style, muscles: [], pauses: [], logo: false, sound: true }) : null,
     status === "done" ? `renders/${userId}/${id}.mp4` : null, status === "failed" ? "render_failed" : null, new Date(at), status === "done" ? new Date(at + 120_000) : null]);
  const fallback = rnd() < 0.07;
  await q(`insert into job_usage (job_id, user_id, model, input_tokens, output_tokens, fallback_model, fallback_input_tokens, fallback_output_tokens, analyse_cpu_s, preview_cpu_s, render_cpu_s,
             upload_bytes, work_bytes, output_bytes, downloads, render_seconds, analyse_seconds, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [id, userId, "claude-haiku-5-5", Math.round(between(2200, 3200)), Math.round(between(400, 800)), fallback ? "claude-sonnet-5-5" : null,
     fallback ? Math.round(between(2300, 3300)) : 0, fallback ? Math.round(between(450, 900)) : 0, between(18, 40), made ? between(2, 6) : between(0, 3),
     made ? between(35, 90) : 0, Math.round(between(25e6, 140e6)), Math.round(between(12e6, 20e6)), status === "done" ? Math.round(between(8e6, 22e6)) : 0,
     status === "done" ? Math.floor(between(1, 4)) : 0, made ? between(60, 140) : null, between(15, 45), new Date(at)]);
  stats.jobs++;
  return id;
}

/** Spend one Reel from a lot on a new video (4% fail first: the Reel comes back, then the retry spends it again). */
async function makeReel(userId, lot, at) {
  if (rnd() < 0.04) {
    const failed = await job(userId, at, "failed");
    await event(userId, lot.lot, failed, "spend", -1, at);
    await event(userId, lot.lot, failed, "render_refund", 1, at + 300_000);
    at += 1_800_000;
  }
  const id = await job(userId, at, "done");
  await event(userId, lot.lot, id, "spend", -1, at);
  lot.left -= 1;
}

async function freeChecks(userId, from) {
  const n = Math.floor(between(0, 3));
  for (let i = 0; i < n; i++) await job(userId, between(from, now), rnd() < 0.3 ? "rejected" : "review");
}

await reset();
if (!process.argv.includes("--reset")) {
  await q("begin");
  for (let i = 1; i <= 72; i++) {
    const joined = start + Math.pow(rnd(), 0.8) * (now - start - DAY);
    const userId = await user(i, joined);
    const uae = rnd() < 0.25;
    const type = rnd() < 0.55 ? "single" : rnd() < 0.27 ? "batch" : "plan";
    await freeChecks(userId, joined);
    if (type === "single") {
      let at = joined;
      for (let k = 0, n = Math.floor(between(1, 5)); k < n && at < now; k++) {
        const p = await purchase(userId, "single", at, uae);
        if (k === 0 && i % 31 === 0) { // a refunded single, unused
          await q(`insert into refunds (id, purchase_id, stripe_refund_id, amount_cents, tax_cents, credits_removed, refunded_at) values ($1,$2,$3,$4,$5,1,$6)`,
            [randomUUID(), p.id, `re_demo_${i}`, p.amount, p.tax, new Date(at + DAY)]);
          await event(userId, p.lot, null, "purchase_refund", -1, at + DAY, `evt_demo_refund_${i}`);
          await q(`update credit_lots set remaining = 0 where id = $1`, [p.lot]);
        } else {
          const lot = { lot: p.lot, left: 1 };
          const t = at + between(0.01, 1.5) * DAY;
          if (t < now) { await makeReel(userId, lot, t); await q(`update credit_lots set remaining = $2 where id = $1`, [p.lot, lot.left]); }
        }
        at += between(5, 30) * DAY;
      }
    } else if (type === "batch") {
      const p = await purchase(userId, "batch", joined, uae);
      const lot = { lot: p.lot, left: 90 };
      const perWeek = between(1, 5);
      for (let t = joined + DAY; t < now && lot.left > 0; t += (7 / perWeek) * DAY * between(0.5, 1.5)) await makeReel(userId, lot, t);
      if (i === 40 && lot.left >= 30) { // a partial refund of 30 unused Reels
        const at = now - 10 * DAY;
        await q(`insert into refunds (id, purchase_id, stripe_refund_id, amount_cents, tax_cents, credits_removed, refunded_at) values ($1,$2,'re_demo_batch',5000,0,30,$3)`, [randomUUID(), p.id, new Date(at)]);
        await event(userId, p.lot, null, "purchase_refund", -30, at, "evt_demo_refund_batch");
        lot.left -= 30;
      }
      await q(`update credit_lots set remaining = $2 where id = $1`, [p.lot, lot.left]);
    } else {
      const subId = `sub_demo_${randomUUID().slice(0, 12)}`;
      let canceledAt = null;
      const lots = [];
      for (let t = joined; t < now; t += 30 * DAY) {
        if (lots.length && rnd() < 0.12) { canceledAt = t - between(1, 20) * DAY; break; }
        const p = await purchase(userId, "plan", t, uae);
        lots.push({ lot: p.lot, left: 10 });
        const used = Math.floor(between(5, 11));
        for (let k = 0; k < used; k++) {
          const at = t + between(0.5, 29) * DAY;
          if (at >= now) continue;
          const l = lots.find((x) => x.left > 0); // monthly Reels: oldest first
          if (l) await makeReel(userId, l, at);
        }
      }
      for (const l of lots) await q(`update credit_lots set remaining = $2 where id = $1`, [l.lot, l.left]);
      await q(`insert into subscriptions (id, user_id, status, price_cents, credits_per_period, started_at, canceled_at, current_period_end) values ($1,$2,$3,1999,10,$4,$5,$6)`,
        [subId, userId, canceledAt ? "canceled" : rnd() < 0.08 ? "past_due" : "active", new Date(joined), canceledAt ? new Date(canceledAt) : null, new Date(now + between(1, 29) * DAY)]);
    }
  }
  for (let m = new Date(start); m.getTime() <= now; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
    const month = m.toISOString().slice(0, 7);
    for (const [label, cents] of [["[demo] Managed Postgres", 1500], ["[demo] Spaces (base)", 500], ["[demo] Web server", 1200], ["[demo] Domain and email", 300]]) {
      await q(`insert into fixed_costs (id, month, label, amount_cents) values ($1,$2,$3,$4)`, [randomUUID(), month, label, cents]);
    }
  }
  await q(`insert into webhook_events (id, type, status, error, received_at) values ('evt_demo_ok_1','checkout.session.completed','ok',null,$1), ('evt_demo_fail_1','invoice.paid','failed','customer not found',$2)`,
    [new Date(now - 2 * DAY), new Date(now - 3_600_000)]);
  await q("commit");
}
console.log(process.argv.includes("--reset") ? "Demo data removed." : `Demo data: ${stats.users} customers, ${stats.purchases} purchases, ${stats.jobs} videos, ${stats.events} ledger entries.`);
await client.end();
