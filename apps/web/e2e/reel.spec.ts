import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const CLIP = path.resolve(__dirname, "../../../services/worker/fixtures/clips/kb_press.mp4");
const LOGO = path.resolve(__dirname, "../public/icons/icon-192.png");

let shotN = 0;
/** SHOTS=1 saves a phone screenshot of each screen for design review (test-results/shots). */
async function shot(page: Page, name: string, fullPage = false) {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(700); // let the entrance animations finish
  await page.screenshot({ path: `test-results/shots/${String(++shotN).padStart(2, "0")}-${name}.png`, fullPage });
}

async function signUp(page: Page, request: Page["request"]) {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/");
  await shot(page, "welcome");
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/verify/);
  await shot(page, "verify");
  let code = "";
  await expect.poll(async () => {
    const r = await request.get(`/api/dev/mailbox?email=${encodeURIComponent(email)}`);
    code = r.ok() ? (await r.json()).code : "";
    return code;
  }).toMatch(/^\d{6}$/);
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/app$/);
}

test("sign up, add a logo, upload, check and choose, make the Reel", async ({ page, context }) => {
  test.setTimeout(420_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signUp(page, page.request);
  await expect(page.getByText("Reels left")).toBeVisible();

  // No install sheet before the trainer has seen value: it comes after the first Reel.
  const install = page.getByRole("dialog", { name: "Get the Musclit app" });
  await expect(install).toHaveCount(0);
  await shot(page, "home-empty");

  // Logo in Settings (PNG; SVGs are turned into PNG on upload).
  await page.getByRole("link", { name: "Settings" }).click();
  const logoChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Upload logo/ }).click();
  await (await logoChooser).setFiles(LOGO);
  await expect(page.getByRole("button", { name: "Change logo" })).toBeVisible();
  await page.getByRole("radio", { name: "Top left" }).click();
  await shot(page, "settings");
  await page.getByRole("link", { name: "Back" }).click();

  // New Reel: first time, we ask them to see how to film it, but they can skip straight to upload.
  await page.getByRole("link", { name: "New Reel" }).first().click();
  await shot(page, "picker");
  await page.getByLabel("Search exercises").fill("press");
  await page.getByRole("link", { name: "Overhead Press" }).click();
  await expect(page.getByRole("link", { name: "Show me how to film it" })).toBeVisible();
  await shot(page, "exercise-first-time");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Skip, upload my video" }).click();
  await (await chooser).setFiles(CLIP);
  await page.waitForURL(/\/app\/reels\//, { timeout: 60_000 });
  const reelUrl = page.url();
  await shot(page, "checking");

  // Check and choose.
  await expect(page.getByRole("heading", { name: "Check and choose" })).toBeVisible({ timeout: 180_000 });
  const preview = page.getByTestId("preview");
  await expect(preview).toBeVisible();
  await expect(page.getByRole("radio", { name: /Scoreboard/ })).toBeVisible(); // all 8 styles offered
  await expect(page.getByRole("switch", { name: /Show my logo/ })).toHaveAttribute("aria-checked", "true");
  const before = await preview.getAttribute("src");
  await page.getByRole("radio", { name: /Bold Sport/ }).click();
  await page.getByLabel("Exercise name on the Reel").fill("KB Press");
  await page.getByRole("button", { name: "Abs", exact: true }).click();
  await expect(page.getByRole("button", { name: "Abs", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Later" }).first().click();
  await expect(page.getByText("Updating preview…")).toBeHidden({ timeout: 45_000 });
  expect(await preview.getAttribute("src")).not.toBe(before); // a fresh preview for the new look
  await shot(page, "check-and-choose");
  await shot(page, "check-and-choose-full", true);

  // Make it.
  await page.getByRole("button", { name: "Make my Reel" }).click();
  await expect(page.getByText("Making your Reel…")).toBeVisible({ timeout: 30_000 });
  await shot(page, "making");
  await expect(page.getByRole("heading", { name: "Your Reel is ready" })).toBeVisible({ timeout: 300_000 });
  // iPhone, first Reel done: now we suggest Add to Home Screen; "Not now" hides it.
  await expect(install).toBeVisible({ timeout: 10_000 });
  await shot(page, "install-sheet");
  await install.getByRole("button", { name: "Not now" }).click();
  await expect(install).toBeHidden();
  await expect(page.getByTestId("reel-video")).toHaveAttribute("src", /renders\//);
  await expect(page.getByTestId("caption")).toContainText("#");
  await page.getByRole("button", { name: "Copy caption" }).click();
  await expect(page.getByRole("button", { name: "Caption copied" })).toBeVisible();
  const dl = await page.request.get(`${reelUrl.replace("/app/reels/", "/api/reels/")}/download`, { maxRedirects: 0 });
  expect(dl.status()).toBe(302);
  await shot(page, "done");

  // After the first upload, Upload is the main action (no more asking).
  await page.goto("/app/new/squat");
  await expect(page.getByRole("button", { name: "Upload video" })).toBeVisible();
  await shot(page, "exercise-card");
  await page.goto("/app/new/squat/how");
  await shot(page, "walkthrough");
  await page.goto("/app");
  await shot(page, "home");
});
