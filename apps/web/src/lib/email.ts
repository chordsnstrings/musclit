import "server-only";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Resend } from "resend";
import { renderEmail, type Email } from "./email-template";
import { alertEmail, codeEmail, paymentFailedEmail, type CodeType } from "./emails";

export const DEV_MAILBOX = path.join(process.env.TMPDIR ?? "/tmp", "musclit-devmail");

/** Send a branded email (HTML plus text). Development (no RESEND_API_KEY): written to the dev mailbox folder instead. */
async function deliver(to: string, e: Email, devName: string) {
  const html = renderEmail(e);
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    mkdirSync(DEV_MAILBOX, { recursive: true });
    writeFileSync(path.join(DEV_MAILBOX, `${to.toLowerCase()}.${devName}.html`), html);
    console.log(`[dev mail] ${to}: ${e.subject}`);
    return;
  }
  // Replies go to a real inbox (hello@ only sends): REPLY_TO_EMAIL, else the refund contact.
  const replyTo = process.env.REPLY_TO_EMAIL || process.env.REFUND_EMAIL || undefined;
  const { error } = await new Resend(key).emails.send({
    from: process.env.EMAIL_FROM ?? "Musclit <hello@musclit.com>", to, subject: e.subject, html, text: e.text, ...(replyTo ? { replyTo } : {}),
  });
  if (error) console.error("[mail] send failed", error.name);
}

export async function sendCodeEmail(email: string, code: string, type: CodeType) {
  if (!process.env.RESEND_API_KEY) {
    // Development: keep the latest code per address for the dev mailbox and e2e tests.
    mkdirSync(DEV_MAILBOX, { recursive: true });
    writeFileSync(path.join(DEV_MAILBOX, `${email.toLowerCase()}.json`), JSON.stringify({ email, code, type, at: Date.now() }));
    console.log(`[dev mail] ${type} code for ${email}: ${code}`);
  }
  await deliver(email, codeEmail(code, type), "code");
}

export const sendPaymentFailedEmail = (to: string) => deliver(to, paymentFailedEmail(), "payment-failed");

/** Admin alerts. */
export const sendEmail = (to: string, subject: string, text: string) => deliver(to, alertEmail(subject, text), "alert");
