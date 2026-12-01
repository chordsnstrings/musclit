// Create Musclit's Stripe products and prices (safe to run again: everything is found by lookup key first).
//   STRIPE_SECRET_KEY=sk_test_... node apps/web/scripts/stripe-setup.mjs          (test mode)
//   STRIPE_SECRET_KEY=sk_live_... node apps/web/scripts/stripe-setup.mjs --live   (live: only when launching)
// Products (docs/PLAN.md §8): "Musclit Reel" with 2 one-time prices ($2 single, $135 for 90), "Musclit monthly plan" with 1
// recurring price ($19.99, 10 Reels). Prices are tax-exclusive so Stripe Tax adds UAE VAT on top where it applies.
// Afterwards, in the Stripe dashboard: add a webhook endpoint for https://<app>/api/stripe/webhook with the events
// listed below, copy its signing secret into STRIPE_WEBHOOK_SECRET, and turn on Stripe Tax if STRIPE_TAX=true.
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!key) { console.error("Set STRIPE_SECRET_KEY."); process.exit(1); }
if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) {
  if (!process.argv.includes("--live")) { console.error("This is a live key. Run with --live only when you mean to change the live account."); process.exit(1); }
}
const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() }); // fetch honours HTTPS_PROXY with NODE_USE_ENV_PROXY=1
// Ask Stripe which mode the key really is: a proxy can swap the key on the way (cloud sessions inject the live key for
// api.stripe.com), so the prefix of STRIPE_SECRET_KEY alone proves nothing.
const { data: probe } = await stripe.products.list({ limit: 1 });
const livemode = probe[0]?.livemode ?? (await stripe.balance.retrieve()).livemode;
if (livemode && !process.argv.includes("--live")) {
  console.error("Stripe says this request is in LIVE mode (the key may have been replaced by a proxy). Nothing was changed. Run with --live only when you mean to change the live account.");
  process.exit(1);
}
console.log(`Stripe mode: ${livemode ? "LIVE" : "test"}`);
const TAX_CODE = "txcd_10000000"; // general electronically supplied services

// The Stripe account is shared with another business: everything Musclit makes is named "Musclit …" and tagged app=musclit.
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://musclit.com").replace(/\/$/, "");
async function product(name, description) {
  const found = await stripe.products.search({ query: `name:'${name}' AND active:'true'` });
  return found.data[0] ?? stripe.products.create({ name, description, tax_code: TAX_CODE, metadata: { app: "musclit" } });
}

async function price(productId, lookupKey, cents, recurring) {
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], active: true });
  if (found.data[0]) return found.data[0];
  return stripe.prices.create({
    product: productId, lookup_key: lookupKey, currency: "usd", unit_amount: cents, tax_behavior: "exclusive", metadata: { app: "musclit" },
    ...(recurring ? { recurring: { interval: "month" } } : {}),
  });
}

const reel = await product("Musclit Reel", "One Musclit Reel: your clip with tracked muscle overlays, pauses, cards and a caption.");
const plan = await product("Musclit monthly plan", "10 Musclit Reels every month. Unused Reels never expire.");
const made = [
  await price(reel.id, "musclit_reel_single", 200, false),
  await price(reel.id, "musclit_reel_batch_90", 13500, false),
  await price(plan.id, "musclit_plan_monthly", 1999, true),
];
for (const p of made) console.log(`${p.lookup_key}: ${p.id} (${(p.unit_amount / 100).toFixed(2)} ${p.currency}${p.recurring ? " / month" : ""})`);

// Customer Portal: Musclit's own configuration (never the account default, which belongs to the whole account):
// update card, see invoices, cancel the plan at the end of the period. Its id goes in STRIPE_PORTAL_CONFIGURATION.
const portals = await stripe.billingPortal.configurations.list({ limit: 100 });
const portal = portals.data.find((c) => c.metadata?.app === "musclit") ?? await stripe.billingPortal.configurations.create({
  business_profile: { headline: "Manage your Musclit plan", privacy_policy_url: `${APP_URL}/privacy`, terms_of_service_url: `${APP_URL}/terms` },
  default_return_url: `${APP_URL}/app/settings`,
  features: { payment_method_update: { enabled: true }, invoice_history: { enabled: true }, subscription_cancel: { enabled: true, mode: "at_period_end" } },
  metadata: { app: "musclit" },
});
console.log(`STRIPE_PORTAL_CONFIGURATION=${portal.id}`);
console.log(`
Webhook events to subscribe: checkout.session.completed, checkout.session.async_payment_succeeded, invoice.paid,
invoice.payment_failed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted,
charge.refunded, charge.updated, charge.succeeded`);
