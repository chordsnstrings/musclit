// Marketing attribution (D62): first-party only. Where each account first came from, and page views per path per day
// (no visitor identifiers). Read by /admin/funnel.
import { date, index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const signupSources = pgTable(
  "signup_sources",
  {
    userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
    landing: text("landing"), // first page seen, e.g. /exercises/deadlift
    referrer: text("referrer"), // referring site's host, empty for direct
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    cta: text("cta"), // which button led to sign-up, e.g. home-hero
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("signup_sources_created_idx").on(t.createdAt)],
);

export const pageViews = pgTable(
  "page_views",
  {
    day: date("day").notNull(),
    path: text("path").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.path] })],
);
