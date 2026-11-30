import "server-only";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Resend } from "resend";

type CodeType = "sign-in" | "email-verification" | "forget-password" | "change-email";
const SUBJECT: Record<CodeType, string> = {
  "email-verification": "Your Musclit code",
  "forget-password": "Reset your Musclit password",
  "sign-in": "Your Musclit sign-in code",
  "change-email": "Confirm your new email",
};
export const DEV_MAILBOX = path.join(process.env.TMPDIR ?? "/tmp", "musclit-devmail");

export async function sendCodeEmail(email: string, code: string, type: CodeType) {
  const text = `Your code is ${code}. It expires in 10 minutes.\n\nType it into Musclit to continue. If you didn't ask for this, you can ignore this email.`;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // Development: no email service. Keep the latest code per address for the dev mailbox and e2e tests.
    mkdirSync(DEV_MAILBOX, { recursive: true });
    writeFileSync(path.join(DEV_MAILBOX, `${email.toLowerCase()}.json`), JSON.stringify({ email, code, type, at: Date.now() }));
    console.log(`[dev mail] ${type} code for ${email}: ${code}`);
    return;
  }
  const resend = new Resend(key);
  const { error } = await resend.emails.send({ from: process.env.EMAIL_FROM ?? "Musclit <hello@musclit.com>", to: email, subject: SUBJECT[type], text });
  if (error) console.error("[mail] send failed", error.name);
}

/** Plain notification email (admin alerts). Development: written to the dev mailbox folder. */
export async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    mkdirSync(DEV_MAILBOX, { recursive: true });
    writeFileSync(path.join(DEV_MAILBOX, `${to.toLowerCase()}.alert.json`), JSON.stringify({ to, subject, text, at: Date.now() }));
    console.log(`[dev mail] ${to}: ${subject}`);
    return;
  }
  const { error } = await new Resend(key).emails.send({ from: process.env.EMAIL_FROM ?? "Musclit <hello@musclit.com>", to, subject, text });
  if (error) console.error("[mail] send failed", error.name);
}
