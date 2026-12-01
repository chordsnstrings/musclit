import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderEmail, type Email } from "./email-template";
import {
  alertEmail, codeEmail, monthlyReelsEmail, passwordChangedEmail, paymentFailedEmail, planEndedEmail, planStartedEmail, reelsAddedEmail,
  refundEmail, welcomeEmail,
} from "./emails";

// Every branded email the web app sends (D72). Set EMAIL_PREVIEW_DIR to also write each one as HTML for a visual check.
const out = process.env.EMAIL_PREVIEW_DIR;
const jan1 = new Date(Date.UTC(2027, 0, 1));
const all: Record<string, Email> = {
  "01-code": codeEmail("482910", "email-verification"),
  "02-welcome": welcomeEmail(),
  "03-sign-in": codeEmail("905127", "sign-in"),
  "04-reset": codeEmail("731406", "forget-password"),
  "05-password-changed": passwordChangedEmail(),
  "06-change-email": codeEmail("268351", "change-email"),
  "09-reels-added": reelsAddedEmail({ credits: 90, amountCents: 13500, taxCents: 0, balance: 92 }),
  "10-plan-started": planStartedEmail({ amountCents: 1999, balance: 12, renewsOn: jan1 }),
  "11-monthly-reels": monthlyReelsEmail({ amountCents: 1999, balance: 17, renewsOn: jan1, now: new Date(Date.UTC(2026, 11, 1)) }),
  "12-payment-failed": paymentFailedEmail(),
  "13-plan-ended": planEndedEmail({ balance: 7 }),
  "14-refund": refundEmail({ amountCents: 200, removed: 1, balance: 0 }),
  "15-alert": alertEmail("Musclit alert: 1 new", "Cost per video above $0.10 in the last hour: $0.14 (7 videos)."),
};

describe("emails", () => {
  it("every email renders in the branded layout with a subject, a text version and no empty placeholders", () => {
    for (const [name, e] of Object.entries(all)) {
      const html = renderEmail(e);
      expect(html, name).toContain("Musclit<span");
      expect(html, name).not.toMatch(/\{\{[a-z_]+\}\}/);
      expect(e.subject.length, name).toBeGreaterThan(5);
      expect(e.text.length, name).toBeGreaterThan(20);
      if (out) {
        mkdirSync(out, { recursive: true });
        writeFileSync(path.join(out, `${name}.html`), html);
      }
    }
  });

  it("codes go in the subject and the body", () => {
    const e = all["01-code"];
    expect(e.subject).toBe("482910 is your Musclit code");
    expect(renderEmail(e)).toContain(">482910<");
    expect(renderEmail(all["04-reset"])).toContain("Reset your password");
  });

  it("billing emails show the right numbers in plain words", () => {
    const added = renderEmail(all["09-reels-added"]);
    expect(all["09-reels-added"].subject).toBe("90 Reels added to Musclit");
    expect(added).toContain("$135.00");
    expect(added).toContain(">92<");
    expect(renderEmail(reelsAddedEmail({ credits: 1, amountCents: 210, taxCents: 10, balance: 1 }))).toContain("VAT");
    expect(renderEmail(all["10-plan-started"])).toContain("1 January");
    expect(all["11-monthly-reels"].subject).toBe("10 new Reels for December");
    expect(renderEmail(all["14-refund"])).toContain("$2.00");
    expect(renderEmail(planEndedEmail({ balance: 0 }))).not.toContain("still yours");
    expect(renderEmail(all["12-payment-failed"])).toContain("/app/settings");
  });

  it("escapes anything that could carry markup", () => {
    const html = renderEmail(alertEmail("Alert <b>x</b>", "Cost <script>alert(1)</script> above $0.10"));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
