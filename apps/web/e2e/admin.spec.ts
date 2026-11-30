import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { shot, signUp, totp } from "./helpers";

const web = path.resolve(__dirname, "..");
const node = (script: string, ...args: string[]) => execFileSync("node", [path.join(web, "scripts", script), ...args], { cwd: web, encoding: "utf8" });

test("admin: 2FA, every view, changes are audited, CSV export", async ({ page, context }) => {
  test.setTimeout(300_000);
  node("seed-demo.mjs");
  const password = "correct-horse-42";
  const email = await signUp(page, password);

  // not an admin yet: the admin area doesn't exist for them
  const res = await page.goto("/admin");
  expect(res?.status()).toBe(404);

  node("make-admin.mjs", email);
  await page.goto("/admin");
  await page.waitForURL(/\/admin\/setup-2fa/);
  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Set up the authenticator" }).click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await shot(page, "admin-2fa-setup");
  await page.getByLabel("2 · Enter the code it shows").fill(totp(secret));
  await page.getByRole("button", { name: "Confirm and open the admin" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.goto("/admin?range=90d");
  await expect(page.getByText("Earned revenue").first()).toBeVisible();
  await shot(page, "admin-overview", true);

  for (const [p, heading, name] of [
    ["/admin/pnl?range=90d&group=month", "Profit and loss", "admin-pnl-earned"],
    ["/admin/pnl?range=90d&group=month&view=cash", "Profit and loss", "admin-pnl-cash"],
    ["/admin/costs?range=90d", "Cost per video", "admin-costs"],
    ["/admin/videos?range=30d", "Videos", "admin-videos"],
    ["/admin/customers", "Customers", "admin-customers"],
    ["/admin/subscribers?range=90d", "Subscribers", "admin-subscribers"],
    ["/admin/purchases?range=90d", "Purchases", "admin-purchases"],
    ["/admin/credits", "Credits (Reels)", "admin-credits"],
  ] as const) {
    await page.goto(p);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await shot(page, name, true);
  }
  await expect(page.getByText("Unused Reels owed (end of period)").or(page.getByText("Reels owed")).first()).toBeVisible();

  // drill down: a customer, then one of their videos
  await page.goto("/admin/customers");
  await page.getByRole("link", { name: /@demo\.musclit\.test/ }).first().click();
  await expect(page.getByText("Lifetime value").first()).toBeVisible();
  await shot(page, "admin-customer", true);
  await page.goto("/admin/videos?range=90d&status=done");
  await page.locator("tbody a").first().click();
  await expect(page.getByText("Total cost")).toBeVisible();
  await shot(page, "admin-video", true);

  // changes: a fixed cost, Reels given, alert checks; all land in the audit log
  await page.goto("/admin/settings");
  await page.getByLabel("What").fill("E2E test cost");
  await page.getByLabel("Amount in $").fill("9.50");
  await page.getByRole("button", { name: "Add cost" }).click();
  await expect(page.getByText(/Added E2E test cost/)).toBeVisible();
  await shot(page, "admin-settings", true);
  await page.goto("/admin/credits");
  await page.getByLabel("Customer email").fill("trainer01@demo.musclit.test");
  await page.getByLabel("Reels (+ to give, − to take)").fill("2");
  await page.getByLabel("Reason").fill("E2E make-good");
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByText("Gave 2 Reels to trainer01@demo.musclit.test.")).toBeVisible();
  await page.goto("/admin/alerts");
  await page.getByRole("button", { name: "Run checks" }).click();
  await expect(page.getByText(/new alert|All clear/)).toBeVisible();
  await expect(page.getByText(/invoice\.paid .* failed/).first()).toBeVisible(); // the seeded failed webhook
  await shot(page, "admin-alerts", true);

  const csv = await page.request.get("/api/admin/export/pnl?range=90d&group=month");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect((await csv.text()).split("\n")[0]).toContain("earnedProfit_usd");

  await page.goto("/admin/audit");
  for (const a of ["fixed_cost.add", "reels.adjust", "alerts.check", "export"]) await expect(page.getByText(a, { exact: true }).first()).toBeVisible();
  await shot(page, "admin-audit", true);

  // logging in again asks for the authenticator code
  await context.clearCookies();
  await page.goto("/login?next=/admin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/login\/2fa/);
  await page.waitForTimeout(31_000 - (Date.now() % 30_000)); // a fresh code, not the one used at setup
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
});
