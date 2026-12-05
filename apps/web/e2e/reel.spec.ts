import { expect, test } from "@playwright/test";
import { currentUserId, paidCheckout, reelsLeft, sendStripe, shot, signUp } from "./helpers";
import path from "node:path";

const CLIP = path.resolve(__dirname, "../../../services/worker/fixtures/clips/kb_swing_side_bright.mp4");
const LOGO = path.resolve(__dirname, "../public/icons/icon-192.png");

test("sign up, add a logo, upload, check and choose, make the Reel", async ({ page, context }) => {
  test.setTimeout(420_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signUp(page);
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
  await page.getByLabel("Search exercises").fill("swing");
  await page.getByRole("link", { name: /Kettlebell Swing/ }).click();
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
  await expect(page.getByRole("radio", { name: /Scoreboard/ })).toBeVisible(); // every style offered
  await expect(page.getByRole("switch", { name: /Show my logo/ })).toHaveAttribute("aria-checked", "true");
  const spin = page.getByRole("switch", { name: /3D spin/ }); // offered (whole body in shot), off until chosen (D79)
  await expect(spin).toHaveAttribute("aria-checked", "false");
  await spin.click();
  await expect(spin).toHaveAttribute("aria-checked", "true");
  const before = await preview.getAttribute("src");
  await page.getByRole("radio", { name: /Bold Sport/ }).click();
  await page.getByLabel("Exercise name on the Reel").fill("KB Swing");
  await page.getByRole("button", { name: "Quads", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quads", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Later" }).first().click();
  await expect(page.getByText("Updating preview…")).toBeHidden({ timeout: 45_000 });
  expect(await preview.getAttribute("src")).not.toBe(before); // a fresh preview for the new look
  await shot(page, "check-and-choose");
  await shot(page, "check-and-choose-full", true);

  // No Reels yet: the screen offers Buy Reels (choices are kept). A paid checkout (signed Stripe event) adds one.
  await page.getByRole("button", { name: "Make my Reel" }).click();
  await expect(page.getByText("You're out of Reels")).toBeVisible();
  await expect(page.getByRole("link", { name: "Buy Reels" })).toHaveAttribute("href", /\/app\/buy\?then=/);
  await shot(page, "out-of-reels");
  const reelPage = page.url();
  await page.getByRole("link", { name: "Buy Reels" }).click();
  await expect(page.getByRole("heading", { name: "Buy Reels" })).toBeVisible();
  await shot(page, "buy-reels");
  await page.goto(reelPage);
  const paid = await sendStripe(page.request, "checkout.session.completed", paidCheckout(await currentUserId(page), "single"));
  expect((await paid.json()).result).toBe("ok");
  expect(await reelsLeft(page)).toBe(1);
  await page.reload();
  await expect(page.getByText("Uses 1 Reel · 1 left")).toBeVisible();
  await expect(page.getByLabel("Exercise name on the Reel")).toHaveValue("KB Swing"); // saved when they tried to make it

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
  expect(await reelsLeft(page)).toBe(0); // the Reel was spent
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
