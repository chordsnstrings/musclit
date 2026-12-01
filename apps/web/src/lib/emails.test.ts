import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-template";
import { alertEmail, codeEmail, paymentFailedEmail } from "./emails";

// Branded emails (D72). Set EMAIL_PREVIEW_DIR to also write each one as HTML for a visual check.
const out = process.env.EMAIL_PREVIEW_DIR;
const save = (name: string, html: string) => {
  if (!out) return;
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, `${name}.html`), html);
};

describe("emails", () => {
  it("sign-up code: code in the subject and the body, plain-text version too", () => {
    const e = codeEmail("482910", "email-verification");
    const html = renderEmail(e);
    expect(e.subject).toBe("482910 is your Musclit code");
    expect(html).toContain(">482910<");
    expect(html).toContain("Musclit<span");
    expect(e.text).toContain("482910");
    save("code", html);
  });

  it("password reset and payment failed render with their own wording", () => {
    const reset = renderEmail(codeEmail("731406", "forget-password"));
    expect(reset).toContain("Reset your password");
    save("reset", reset);
    const pay = paymentFailedEmail();
    const html = renderEmail(pay);
    expect(html).toContain("Update your card");
    expect(html).toContain("/app/settings");
    save("payment-failed", html);
  });

  it("escapes anything that could carry markup", () => {
    const html = renderEmail(alertEmail("Alert <b>x</b>", "Cost <script>alert(1)</script> above $0.10"));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    save("alert", html);
  });
});
