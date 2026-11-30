import { expect, test } from "@playwright/test";
import pg from "pg";
import { currentUserId, env, shot } from "./helpers";

// Marketing site (D62): pages render on a phone without sideways scrolling, CTAs lead to sign-up,
// and the account remembers where it first came from (first-party attribution).
test("a visitor lands on an exercise page, signs up from its button, and the source is saved", async ({ page }) => {
  await page.goto("/exercises/deadlift?utm_source=e2e&utm_medium=test&utm_campaign=site-spec");
  await expect(page.getByRole("heading", { level: 1, name: "What muscles does the deadlift work?" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width)).toBe(true);
  await shot(page, "site-exercise");

  // Browse on, then start from the exercise page's own button.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Film a set");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width)).toBe(true);
  await shot(page, "site-home");
  await page.goto("/exercises/deadlift");
  await page.getByRole("link", { name: "Make a deadlift Reel" }).click();
  await page.waitForURL(/\/signup\?from=ex-deadlift-reel/);

  const email = `e2e-site-${Date.now()}@example.com`;
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/verify/);
  let code = "";
  await expect.poll(async () => {
    const r = await page.request.get(`/api/dev/mailbox?email=${encodeURIComponent(email)}`);
    code = r.ok() ? (await r.json()).code : "";
    return code;
  }).toMatch(/^\d{6}$/);
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/app$/);

  const db = new pg.Client({ connectionString: env("DATABASE_URL") });
  await db.connect();
  try {
    const { rows } = await db.query("select landing, utm_source, utm_campaign, cta from signup_sources where user_id = $1", [await currentUserId(page)]);
    expect(rows[0]).toEqual({ landing: "/exercises/deadlift", utm_source: "e2e", utm_campaign: "site-spec", cta: "ex-deadlift-reel" });
    const views = await db.query("select coalesce(sum(views), 0)::int as n from page_views where path = '/exercises/deadlift' and day = current_date");
    expect(views.rows[0].n).toBeGreaterThan(0);
  } finally {
    await db.end();
  }
});

test("pricing calculator, body-map tool and machine-readable files work", async ({ page, request }) => {
  await page.goto("/pricing");
  await expect(page.getByText("Each month you get back")).toBeVisible();
  await shot(page, "site-pricing");

  await page.goto("/tools/body-map");
  const chip = page.getByRole("button", { name: /^Calves/ });
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");

  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const p of ["/pricing", "/exercises/deadlift", "/muscles/back", "/compare/musclit-vs-capcut", "/guides/how-to-film-exercise-videos-on-your-phone"]) expect(sitemap).toContain(p);
  expect(await (await request.get("/llms.txt")).text()).toContain("# Musclit");
  expect(await (await request.get("/robots.txt")).text()).toMatch(/Disallow: \//); // not indexable outside production
});
