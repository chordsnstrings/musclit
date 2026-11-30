import { expect, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";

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
