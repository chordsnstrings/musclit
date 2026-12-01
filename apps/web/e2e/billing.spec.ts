import { expect, test } from "@playwright/test";
import pg from "pg";
import { currentUserId, env, paidCheckout, reelsLeft, sendStripe, signUp } from "./helpers";

/*
 * The paid-beta gate (docs/PLAN.md §8): webhooks and the ledger, end to end, with Stripe events signed exactly as Stripe
 * signs them. No Stripe account or network needed; the real signature check, idempotency and ledger run.
 */
test("billing: purchases, plan, refunds, idempotency and signatures", async ({ page }) => {
  test.setTimeout(120_000);
  await signUp(page);
  const uid = await currentUserId(page);
  const run = Date.now(); // charge ids are unique in the database: one per run
  const db = new pg.Client({ connectionString: env("DATABASE_URL") });
  await db.connect();
  const one = async <T>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0] as T;
  try {
    expect(await reelsLeft(page)).toBe(0);

    // a forged event is refused
    const bad = await page.request.post("/api/stripe/webhook", { data: "{}", headers: { "stripe-signature": "t=1,v1=nope", "content-type": "application/json" } });
    expect(bad.status()).toBe(400);

    // 90 Reels, with 5% UAE VAT; Stripe delivers it twice
    const batch = paidCheckout(uid, "batch", `batch_${Date.now()}`);
    const evt = `evt_test_batch_${Date.now()}`;
    expect((await (await sendStripe(page.request, "checkout.session.completed", batch, evt)).json()).result).toBe("ok");
    expect((await (await sendStripe(page.request, "checkout.session.completed", batch, evt)).json()).result).toBe("duplicate");
    expect(await reelsLeft(page)).toBe(90);
    const p = await one<{ amount_cents: number; tax_cents: number; fee_cents: number; credits: number }>("select * from purchases where stripe_object_id = $1", [batch.id]);
    expect(p).toMatchObject({ amount_cents: 14175, tax_cents: 675, fee_cents: 0, credits: 90 });
    const lot = await one<{ unit_revenue_micros: number }>("select unit_revenue_micros from credit_lots where purchase_id = (select id from purchases where stripe_object_id = $1)", [batch.id]);
    expect(lot.unit_revenue_micros).toBe(1_500_000); // $1.50 net per Reel

    // the exact Stripe fee arrives later with the charge's balance transaction
    await sendStripe(page.request, "charge.updated", { id: `ch_test_batch_${run}`, object: "charge", payment_intent: batch.payment_intent, balance_transaction: { id: "txn_test", fee: 441 } });
    expect((await one<{ fee_cents: number }>("select fee_cents from purchases where stripe_object_id = $1", [batch.id])).fee_cents).toBe(441);

    // the monthly plan: checkout grants nothing (both events fire for month 1), the paid invoice grants 10
    const sub = `sub_test_${Date.now()}`;
    await sendStripe(page.request, "checkout.session.completed", { id: `cs_test_sub_${Date.now()}`, object: "checkout.session", mode: "subscription", payment_status: "paid", client_reference_id: uid, metadata: { userId: uid, kind: "plan" }, subscription: sub, customer: batch.customer });
    expect(await reelsLeft(page)).toBe(90);
    const invoice = { id: `in_test_${Date.now()}`, object: "invoice", customer: batch.customer, amount_paid: 1999, total_taxes: [], period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
      parent: { type: "subscription_details", subscription_details: { subscription: sub, metadata: { userId: uid } } }, payments: { data: [{ payment: { payment_intent: `pi_test_inv_${Date.now()}` } }] } };
    const invEvt = `evt_test_inv_${Date.now()}`;
    expect((await (await sendStripe(page.request, "invoice.paid", invoice, invEvt)).json()).result).toBe("ok");
    expect((await (await sendStripe(page.request, "invoice.paid", invoice, invEvt)).json()).result).toBe("duplicate");
    expect(await reelsLeft(page)).toBe(100);
    expect((await one<{ status: string }>("select status from subscriptions where id = $1", [sub])).status).toBe("active");

    // a failed payment flags the plan; a cancel keeps every unused Reel
    await sendStripe(page.request, "invoice.payment_failed", { ...invoice, id: `in_test_fail_${Date.now()}` });
    expect((await one<{ status: string }>("select status from subscriptions where id = $1", [sub])).status).toBe("past_due");
    await sendStripe(page.request, "customer.subscription.deleted", { id: sub, object: "subscription", customer: batch.customer, status: "canceled", metadata: { userId: uid }, start_date: Math.floor(Date.now() / 1000) - 86400, ended_at: Math.floor(Date.now() / 1000), items: { data: [] } });
    expect((await one<{ status: string }>("select status from subscriptions where id = $1", [sub])).status).toBe("canceled");
    expect(await reelsLeft(page)).toBe(100);

    // a full refund of the plan invoice removes its 10 unused Reels; a $50 partial refund of the 90-pack removes 31 ($1.50 net each)
    await sendStripe(page.request, "charge.refunded", { id: `ch_test_inv_${run}`, object: "charge", payment_intent: invoice.payments.data[0].payment.payment_intent, amount_refunded: 1999, refunded: true });
    expect(await reelsLeft(page)).toBe(90);
    await sendStripe(page.request, "charge.refunded", { id: `ch_test_batch_${run}`, object: "charge", payment_intent: batch.payment_intent, amount_refunded: 5000, refunded: false });
    const refund = await one<{ credits_removed: number; tax_cents: number }>("select credits_removed, tax_cents from refunds where stripe_refund_id = $1", [`ch_test_batch_${run}:5000`]);
    expect(refund.tax_cents).toBe(238); // the VAT share of the refund
    expect(refund.credits_removed).toBe(Math.floor((5000 - 238) / 150)); // 31
    expect(await reelsLeft(page)).toBe(90 - 31);

    // the ledger adds up: grants - refunds = Reels left
    const sum = await one<{ n: number }>("select coalesce(sum(delta), 0)::int as n from credit_events where user_id = $1", [uid]);
    expect(sum.n).toBe(await reelsLeft(page));
    expect((await one<{ n: number }>("select count(*)::int as n from webhook_events where status = 'failed' and id like 'evt_test_%' and payload->'data'->'object'->>'client_reference_id' = $1", [uid])).n).toBe(0);

    // the Stripe account is shared: another business's events are ignored, never failed (no retries, no alerts)
    const t = Date.now();
    for (const [type, object] of [
      ["checkout.session.completed", { id: `cs_test_other_${t}`, object: "checkout.session", mode: "payment", payment_status: "paid", client_reference_id: "someone-elses-user", metadata: { kind: "single" }, amount_total: 9900 }],
      ["invoice.paid", { id: `in_test_other_${t}`, object: "invoice", customer: "cus_test_other", amount_paid: 9900, parent: { subscription_details: { subscription: "sub_test_other", metadata: {} } } }],
      ["customer.subscription.updated", { id: `sub_test_other_${t}`, object: "subscription", customer: "cus_test_other", status: "active", metadata: {} }],
      ["charge.refunded", { id: `ch_test_other_${t}`, object: "charge", payment_intent: `pi_test_other_${t}`, amount_refunded: 9900, refunded: true, metadata: {} }],
    ] as [string, Record<string, unknown>][]) {
      const r = await sendStripe(page.request, type, object);
      expect(r.status(), type).toBe(200);
      expect((await r.json()).result, type).toBe("ignored");
    }
    expect(await reelsLeft(page)).toBe(90 - 31); // nothing changed for our trainer
  } finally {
    await db.end();
  }
});
