// Billing (docs/PLAN.md §8). Stripe webhooks are the only writers of purchases, refunds, subscriptions and grants (M5);
// renders write spends and render refunds. Money is integer cents (USD); credits are whole Reels.
import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { jobs } from "./app-schema";

export type PurchaseKind = "single" | "batch" | "plan";
export type LotSource = "single" | "batch" | "monthly" | "manual" | "promo";
export type CreditEventKind = "grant" | "spend" | "render_refund" | "purchase_refund" | "adjust";

/** One paid Stripe charge: a checkout (single, batch) or a plan invoice. */
export const purchases = pgTable(
  "purchases",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
    kind: text("kind").$type<PurchaseKind>().notNull(),
    stripeObjectId: text("stripe_object_id").unique(), // checkout session or invoice id
    stripeChargeId: text("stripe_charge_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(), // for the fee (balance transaction) and refunds
    amountCents: integer("amount_cents").notNull(), // what the customer paid, tax included
    taxCents: integer("tax_cents").notNull().default(0), // UAE VAT via Stripe Tax: not our revenue
    feeCents: integer("fee_cents").notNull().default(0), // exact Stripe fee from the balance transaction
    credits: integer("credits").notNull(),
    currency: text("currency").notNull().default("usd"),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("purchases_user_idx").on(t.userId), index("purchases_paid_idx").on(t.paidAt)],
);

export const refunds = pgTable(
  "refunds",
  {
    id: text("id").primaryKey(),
    purchaseId: text("purchase_id").notNull().references(() => purchases.id, { onDelete: "cascade" }),
    stripeRefundId: text("stripe_refund_id").unique(),
    amountCents: integer("amount_cents").notNull(), // tax included, as refunded
    taxCents: integer("tax_cents").notNull().default(0),
    creditsRemoved: integer("credits_removed").notNull().default(0), // that purchase's unused Reels
    refundedAt: timestamp("refunded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refunds_at_idx").on(t.refundedAt)],
);

/** A grant of Reels. Each spend points at the lot it used (monthly lots first), so refunds and earned revenue are exact. */
export const creditLots = pgTable(
  "credit_lots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
    purchaseId: text("purchase_id").references(() => purchases.id, { onDelete: "set null" }),
    source: text("source").$type<LotSource>().notNull(),
    credits: integer("credits").notNull(),
    remaining: integer("remaining").notNull(),
    unitRevenueMicros: integer("unit_revenue_micros").notNull().default(0), // net of tax, per Reel (millionths of USD)
    unitFeeMicros: integer("unit_fee_micros").notNull().default(0), // Stripe fee spread across the lot
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("credit_lots_user_idx").on(t.userId, t.createdAt)],
);

/** The ledger. Idempotent on the Stripe event id. Never edited: corrections are new rows. */
export const creditEvents = pgTable(
  "credit_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
    lotId: text("lot_id").references(() => creditLots.id, { onDelete: "restrict" }),
    jobId: text("job_id").references(() => jobs.id, { onDelete: "set null" }),
    kind: text("kind").$type<CreditEventKind>().notNull(),
    delta: integer("delta").notNull(),
    stripeEventId: text("stripe_event_id"),
    actorId: text("actor_id"), // the admin, for manual adjustments
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("credit_events_stripe_uq").on(t.stripeEventId, t.kind, t.lotId),
    index("credit_events_user_idx").on(t.userId, t.createdAt),
    index("credit_events_created_idx").on(t.createdAt),
  ],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(), // Stripe subscription id
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
    status: text("status").$type<"active" | "past_due" | "canceled">().notNull(),
    priceCents: integer("price_cents").notNull(),
    creditsPerPeriod: integer("credits_per_period").notNull().default(10),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  },
  (t) => [index("subscriptions_user_idx").on(t.userId)],
);

/** Every Stripe webhook received: for idempotency, debugging and the "webhook failure" alert. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: text("id").primaryKey(), // Stripe event id
    type: text("type").notNull(),
    status: text("status").$type<"ok" | "failed" | "ignored">().notNull(),
    error: text("error"),
    payload: jsonb("payload"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (t) => [index("webhook_events_received_idx").on(t.receivedAt)],
);
