import "server-only";
import { appUrl, part, type Email } from "./email-template";

// Every email the web app sends, in plain words (CLAUDE.md UX rules), as branded HTML plus a text version (D72).
export type CodeType = "sign-in" | "email-verification" | "forget-password" | "change-email";

const CODE_COPY: Record<CodeType, { subject: (c: string) => string; eyebrow: string; title: string; lead: string; note: string }> = {
  "email-verification": {
    subject: (c) => `${c} is your Musclit code`, eyebrow: "Verify your email", title: "Here's your code",
    lead: "Type it into Musclit to finish setting up your account. It works for 10 minutes.",
    note: "Didn't sign up? You can ignore this email. Nothing happens without the code.",
  },
  "forget-password": {
    subject: () => "Reset your Musclit password", eyebrow: "Password reset", title: "Reset your password",
    lead: "Enter this code in Musclit, then choose a new password. It works for 10 minutes.",
    note: "Didn't ask to reset it? Ignore this email and your password stays as it is.",
  },
  "sign-in": {
    subject: (c) => `${c} is your Musclit sign-in code`, eyebrow: "Sign in", title: "Your sign-in code",
    lead: "Type it into Musclit to sign in. It works for 10 minutes.",
    note: "Didn't try to sign in? Ignore this email. Your account stays locked without the code.",
  },
  "change-email": {
    subject: (c) => `${c} confirms your new email`, eyebrow: "New email", title: "Confirm your new email",
    lead: "Type this code into Musclit to switch your account to this address. It works for 10 minutes.",
    note: "Didn't ask for this? Ignore this email and nothing changes.",
  },
};

export function codeEmail(code: string, type: CodeType): Email {
  const c = CODE_COPY[type];
  return {
    subject: c.subject(code), preheader: c.lead, eyebrow: c.eyebrow, title: c.title, note: c.note,
    content_html: part("code", { code }) + part("paragraph", { text: c.lead }),
    text: `${c.title}\n\n${code}\n\n${c.lead}\n\n${c.note}\n\nMusclit · ${appUrl()}`,
  };
}

export function paymentFailedEmail(): Email {
  const url = `${appUrl()}/app/settings`;
  const lead = "Your card was declined for this month's Musclit plan. Your unused Reels are safe and still yours.";
  return {
    subject: "Your Musclit payment didn't go through", preheader: lead, eyebrow: "Monthly plan",
    title: "We couldn't take this month's payment",
    content_html: part("paragraph", { text: lead }) + part("button", { label: "Update your card", url })
      + part("paragraph", { text: "Stripe tries again over the next few days. Updating your card now keeps your 10 monthly Reels coming." }),
    note: "Want to stop the plan instead? You can cancel any time in Settings. Reels you have never expire.",
    text: `We couldn't take this month's payment.\n\n${lead}\n\nUpdate your card: ${url} (Settings → Manage plan)\n\nMusclit · ${appUrl()}`,
  };
}

/** Admin alerts: same look, the alert lines as paragraphs. */
export function alertEmail(subject: string, text: string): Email {
  const lines = text.split("\n").filter((l) => l.trim());
  return {
    subject, preheader: lines[0] ?? subject, eyebrow: "Admin alert", title: subject,
    content_html: lines.map((l) => part("paragraph", { text: l })).join("") + part("button", { label: "Open admin", url: `${appUrl()}/admin/alerts` }),
    note: "Sent to the addresses in ALERT_EMAIL. Alerts are also listed in admin.",
    text,
  };
}
