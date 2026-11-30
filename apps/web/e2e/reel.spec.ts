import { expect, test } from "@playwright/test";
import path from "node:path";

const CLIP = path.resolve(__dirname, "../../../services/worker/fixtures/clips/kb_press.mp4");

test("sign up, verify, pick an exercise, upload and get the free check", async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/verify/);

  let code = "";
  await expect.poll(async () => {
    const r = await request.get(`/api/dev/mailbox?email=${encodeURIComponent(email)}`);
    code = r.ok() ? (await r.json()).code : "";
    return code;
  }).toMatch(/^\d{6}$/);
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/app$/);
  await expect(page.getByText("Reels left")).toBeVisible();

  // iPhone: the install overlay explains Add to Home Screen; "Not now" hides it.
  const install = page.getByRole("dialog", { name: "Get the Musclit app" });
  await expect(install).toBeVisible();
  await install.getByRole("button", { name: "Not now" }).click();
  await expect(install).toBeHidden();

  await page.getByRole("link", { name: /new reel/i }).first().click();
  await page.getByLabel("Search exercises").fill("press");
  await page.getByRole("link", { name: "Overhead Press" }).click();
  await expect(page.getByRole("heading", { name: "Overhead Press" })).toBeVisible();
  await page.getByRole("link", { name: "Choose video" }).click();
  await page.getByTestId("file").setInputFiles(CLIP);

  await page.waitForURL(/\/app\/reels\//, { timeout: 60_000 });
  await expect(page.getByText(/Ready to check and choose|Ready, with tips to improve|Needs a new video/)).toBeVisible({ timeout: 180_000 });
  await page.screenshot({ path: "test-results/reel-status.png", fullPage: true });
});
