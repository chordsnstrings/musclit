import { expect, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import Stripe from "stripe";
import type { APIRequestContext } from "@playwright/test";

/** Sign up with the email-code flow (codes come from the dev mailbox). Returns the email. */
export async function signUp(page: Page, password = "correct-horse-42") {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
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
  return email;
}

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits), what an authenticator app shows. */
export function totp(secretBase32: string, at = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secretBase32.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

let shotN = 0;
/** SHOTS=1 saves a screenshot of each screen for design review (test-results/shots). */
export async function shot(page: Page, name: string, fullPage = false) {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(700); // let the entrance animations finish
  await page.screenshot({ path: `test-results/shots/${String(++shotN).padStart(2, "0")}-${name}.png`, fullPage });
}

// ---- billing: signed Stripe test events (the real signature check runs; no Stripe account needed)

export function env(name: string): string {
  if (process.env[name]) return process.env[name]!;
  const line = readFileSync(path.resolve(__dirname, "../.env.local"), "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).replace(/^"|"$/g, "") : "";
}

export async function sendStripe(request: APIRequestContext, type: string, object: Record<string, unknown>, id = `evt_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`) {
  const payload = JSON.stringify({ id, object: "event", type, created: Math.floor(Date.now() / 1000), data: { object }, api_version: "2026-11-18.endive", livemode: false, pending_webhooks: 0, request: null });
  const header = new Stripe("sk_test_unused").webhooks.generateTestHeaderString({ payload, secret: env("STRIPE_WEBHOOK_SECRET") });
  return request.post("/api/stripe/webhook", { data: payload, headers: { "stripe-signature": header, "content-type": "application/json" } });
}

export async function currentUserId(page: Page): Promise<string> {
  return (await (await page.request.get("/api/auth/get-session")).json()).user.id;
}

/** What Stripe sends when a checkout for 1 Reel (or 90) is paid. */
export const paidCheckout = (userId: string, kind: "single" | "batch", suffix = `${Date.now()}`) => ({
  id: `cs_test_${suffix}`, object: "checkout.session", mode: "payment", payment_status: "paid", client_reference_id: userId, metadata: { userId, kind },
  amount_total: kind === "single" ? 210 : 14175, total_details: { amount_tax: kind === "single" ? 10 : 675 }, payment_intent: `pi_test_${suffix}`, customer: `cus_test_${userId.slice(0, 8)}`,
});

export async function reelsLeft(page: Page): Promise<number> {
  return (await (await page.request.get("/api/billing/status")).json()).reelsLeft;
}
