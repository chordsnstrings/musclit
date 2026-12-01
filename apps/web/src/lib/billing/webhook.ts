import "server-only";
import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { db, schema as s } from "@musclit/db";
import { sendEmail } from "../email";
import { grantPurchase, refundPurchase } from "./ledger";
import { PLANS, isKind } from "./plans";
import { feeForPaymentIntent, feeInChargeCurrency, stripe } from "./stripe";

/*
 * Stripe webhooks are the only source of truth for Reels (docs/PLAN.md §8). Every event is recorded in webhook_events;
 * a duplicate is skipped, a failure is stored (and alerted) and Stripe retries it.
 */
type R = "ok" | "ignored";
const id = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));
const date = (secs: number | null | undefined) => (secs ? new Date(secs * 1000) : null);

// The Stripe account is shared with another business, and Stripe sends every account event to every endpoint.
// Act only on Musclit's objects: tagged app=musclit at checkout, or belonging to a Musclit user; ignore the rest.
const ours = (m?: Stripe.Metadata | null) => m?.app === "musclit";
async function knownUser(userId: string | null | undefined) {
  if (!userId) return false;
  const [u] = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.id, userId));
  return !!u;
}

async function userForCustomer(customerId: string | null) {
  if (!customerId) return null;
  const [u] = await db.select({ id: s.user.id, email: s.user.email }).from(s.user).where(eq(s.user.stripeCustomerId, customerId));
  return u ?? null;
}

async function linkCustomer(userId: string, customerId: string | null) {
  if (customerId) await db.update(s.user).set({ stripeCustomerId: customerId }).where(sql`${s.user.id} = ${userId} and ${s.user.stripeCustomerId} is null`);
}

const SUB_STATUS: Record<string, "active" | "past_due" | "canceled"> = {
  active: "active", trialing: "active", past_due: "past_due", unpaid: "past_due", incomplete: "past_due", canceled: "canceled", incomplete_expired: "canceled", paused: "past_due",
};

async function upsertSubscription(sub: { id: string; userId: string; status: "active" | "past_due" | "canceled"; startedAt?: Date | null; canceledAt?: Date | null; periodEnd?: Date | null }) {
  await db.insert(s.subscriptions).values({
    id: sub.id, userId: sub.userId, status: sub.status, priceCents: PLANS.plan.priceCents, creditsPerPeriod: PLANS.plan.credits,
    startedAt: sub.startedAt ?? new Date(), canceledAt: sub.canceledAt ?? null, currentPeriodEnd: sub.periodEnd ?? null,
  }).onConflictDoUpdate({
    target: s.subscriptions.id,
    set: { status: sub.status, ...(sub.canceledAt !== undefined ? { canceledAt: sub.canceledAt } : {}), ...(sub.periodEnd ? { currentPeriodEnd: sub.periodEnd } : {}) },
  });
}

async function onCheckout(event: Stripe.Event, cs: Stripe.Checkout.Session): Promise<R> {
  const userId = cs.client_reference_id ?? cs.metadata?.userId;
  if (!(await knownUser(userId))) {
    if (ours(cs.metadata)) throw new Error(`checkout ${cs.id} has no Musclit user`);
    return "ignored"; // another business on the same Stripe account
  }
  if (!userId) return "ignored";
  await linkCustomer(userId, id(cs.customer));
  if (cs.mode === "subscription") {
    // the first month's Reels come with invoice.paid, never here (both fire for month 1)
    const subId = id(cs.subscription);
    if (subId) await upsertSubscription({ id: subId, userId, status: "active", startedAt: new Date() });
    return "ok";
  }
  if (cs.payment_status !== "paid") return "ignored"; // async methods finish with checkout.session.async_payment_succeeded
  const kind = cs.metadata?.kind;
  if (!isKind(kind) || kind === "plan") throw new Error(`checkout ${cs.id} has no product kind`);
  const [done] = await db.select({ id: s.purchases.id }).from(s.purchases).where(eq(s.purchases.stripeObjectId, cs.id));
  if (done) return "ok";
  const pi = id(cs.payment_intent);
  const fee = await feeForPaymentIntent(pi);
  await db.transaction((tx) => grantPurchase(tx, {
    userId, kind, credits: PLANS[kind].credits, amountCents: cs.amount_total ?? 0, taxCents: cs.total_details?.amount_tax ?? 0, feeCents: fee?.fee ?? 0,
    stripeObjectId: cs.id, paymentIntentId: pi, chargeId: fee?.chargeId ?? null, paidAt: date(event.created) ?? new Date(), eventId: event.id,
  }));
  return "ok";
}

async function onInvoicePaid(event: Stripe.Event, inv: Stripe.Invoice): Promise<R> {
  const details = inv.parent?.subscription_details;
  const subId = id(details?.subscription as string | { id: string } | null);
  if (!subId) return "ignored"; // only plan invoices grant Reels
  const userId = details?.metadata?.userId ?? (await userForCustomer(id(inv.customer)))?.id;
  if (!userId || !(await knownUser(userId))) {
    if (ours(details?.metadata)) throw new Error(`invoice ${inv.id} has no Musclit user`);
    return "ignored";
  }
  const [done] = await db.select({ id: s.purchases.id }).from(s.purchases).where(eq(s.purchases.stripeObjectId, inv.id!));
  if (!done) {
    const pi = id(inv.payments?.data?.[0]?.payment?.payment_intent as string | { id: string } | undefined);
    const fee = await feeForPaymentIntent(pi);
    await db.transaction((tx) => grantPurchase(tx, {
      userId, kind: "plan", credits: PLANS.plan.credits, amountCents: inv.amount_paid, taxCents: (inv.total_taxes ?? []).reduce((a, t) => a + t.amount, 0),
      feeCents: fee?.fee ?? 0, stripeObjectId: inv.id!, paymentIntentId: pi, chargeId: fee?.chargeId ?? null, paidAt: date(event.created) ?? new Date(), eventId: event.id,
    }));
  }
  await upsertSubscription({ id: subId, userId, status: "active", periodEnd: date(inv.period_end) });
  return "ok";
}

async function onSubscription(sub: Stripe.Subscription, deleted: boolean): Promise<R> {
  const userId = sub.metadata?.userId ?? (await userForCustomer(id(sub.customer)))?.id;
  if (!userId || !(await knownUser(userId))) {
    if (ours(sub.metadata)) throw new Error(`subscription ${sub.id} has no Musclit user`);
    return "ignored";
  }
  const periodEnd = (sub.items?.data?.[0] as { current_period_end?: number } | undefined)?.current_period_end;
  await upsertSubscription({
    id: sub.id, userId, status: deleted ? "canceled" : (SUB_STATUS[sub.status] ?? "active"), startedAt: date(sub.start_date),
    canceledAt: deleted ? (date(sub.ended_at) ?? new Date()) : date(sub.canceled_at), periodEnd: date(periodEnd),
  });
  return "ok"; // unused Reels stay after a cancel: they never expire
}

async function onPaymentFailed(inv: Stripe.Invoice): Promise<R> {
  const subId = id(inv.parent?.subscription_details?.subscription as string | { id: string } | null);
  const u = await userForCustomer(id(inv.customer));
  if (!u && !ours(inv.parent?.subscription_details?.metadata)) return "ignored";
  if (subId) await db.update(s.subscriptions).set({ status: "past_due" }).where(eq(s.subscriptions.id, subId));
  if (u) {
    await sendEmail(u.email, "Your Musclit payment didn't go through",
      `We couldn't take this month's payment for your Musclit plan. Your unused Reels are safe.\n\nUpdate your card here: ${process.env.NEXT_PUBLIC_APP_URL ?? ""}/app/settings (Manage plan).`);
  }
  return "ok";
}

async function onRefund(event: Stripe.Event, ch: Stripe.Charge): Promise<R> {
  const pi = id(ch.payment_intent);
  const [p] = await db.select().from(s.purchases).where(pi ? eq(s.purchases.stripePaymentIntentId, pi) : eq(s.purchases.stripeChargeId, ch.id));
  if (!p) {
    if (ours(ch.metadata)) throw new Error(`refund for unknown Musclit charge ${ch.id}`);
    return "ignored";
  }
  const [{ already }] = await db.select({ already: sql<number>`coalesce(sum(${s.refunds.amountCents}), 0)::int` }).from(s.refunds).where(eq(s.refunds.purchaseId, p.id));
  const amount = ch.amount_refunded - already;
  if (amount <= 0) return "ignored";
  const tax = p.amountCents ? Math.round((p.taxCents * amount) / p.amountCents) : 0;
  await db.transaction((tx) => refundPurchase(tx, {
    purchaseId: p.id, refundCents: amount, taxCents: tax, full: ch.refunded, stripeRefundId: `${ch.id}:${ch.amount_refunded}`, eventId: event.id, at: date(event.created) ?? new Date(),
  }));
  return "ok";
}

/** A fee that wasn't ready at checkout arrives with the charge's balance transaction. */
async function onChargeUpdated(ch: Stripe.Charge): Promise<R> {
  const pi = id(ch.payment_intent);
  if (!pi || !ch.balance_transaction) return "ignored";
  const [p] = await db.select().from(s.purchases).where(eq(s.purchases.stripePaymentIntentId, pi));
  if (!p || p.feeCents > 0) return "ignored";
  const bt = typeof ch.balance_transaction === "object" ? ch.balance_transaction
    : await stripe()?.balanceTransactions.retrieve(ch.balance_transaction).catch(() => null);
  const fee = bt ? feeInChargeCurrency(ch, bt) : null;
  if (fee === null) return "ignored";
  await db.transaction(async (tx) => {
    await tx.update(s.purchases).set({ feeCents: fee, stripeChargeId: ch.id }).where(eq(s.purchases.id, p.id));
    await tx.update(s.creditLots).set({ unitFeeMicros: Math.round((fee * 10_000) / p.credits) }).where(eq(s.creditLots.purchaseId, p.id));
  });
  return "ok";
}

export async function handleStripeEvent(event: Stripe.Event): Promise<"ok" | "ignored" | "duplicate"> {
  const [prev] = await db.select().from(s.webhookEvents).where(eq(s.webhookEvents.id, event.id));
  if (prev && prev.status !== "failed") return "duplicate";
  try {
    const o = event.data.object as unknown;
    let r: "ok" | "ignored";
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": r = await onCheckout(event, o as Stripe.Checkout.Session); break;
      case "invoice.paid": r = await onInvoicePaid(event, o as Stripe.Invoice); break;
      case "customer.subscription.created":
      case "customer.subscription.updated": r = await onSubscription(o as Stripe.Subscription, false); break;
      case "customer.subscription.deleted": r = await onSubscription(o as Stripe.Subscription, true); break;
      case "invoice.payment_failed": r = await onPaymentFailed(o as Stripe.Invoice); break;
      case "charge.refunded": r = await onRefund(event, o as Stripe.Charge); break;
      case "charge.updated":
      case "charge.succeeded": r = await onChargeUpdated(o as Stripe.Charge); break;
      default: r = "ignored";
    }
    await db.insert(s.webhookEvents).values({ id: event.id, type: event.type, status: r, payload: null })
      .onConflictDoUpdate({ target: s.webhookEvents.id, set: { status: r, error: null } });
    return r;
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.insert(s.webhookEvents).values({ id: event.id, type: event.type, status: "failed", error, payload: event as unknown as Record<string, unknown> })
      .onConflictDoUpdate({ target: s.webhookEvents.id, set: { status: "failed", error } });
    throw e;
  }
}
