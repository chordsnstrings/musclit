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

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const reels = (n: number) => `${n} Reel${n === 1 ? "" : "s"}`;
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const rows = (r: [string, string][], total?: [string, string]) =>
  part("receipt", { rows_html: r.map(([label, value]) => part("row", { label, value })).join("") + (total ? part("total", { label: total[0], value: total[1] }) : "") });
const footer = () => `\n\nMusclit · ${appUrl()}`;
const left = (n: number) => part("stat", { value: String(n), label: `${n === 1 ? "Reel" : "Reels"} left to use` });

/** After the sign-up code is accepted. */
export function welcomeEmail(): Email {
  const url = `${appUrl()}/app/new`;
  const lead = "You're in. Here's how to get a great first Reel from a clip you already have, or one you film today.";
  const steps: [string, string][] = [
    ["Film it the right way", "Phone upright, whole body in the frame, steady, good light. Each exercise shows you the exact angle."],
    ["Upload and we check it", "A free check for framing, light and shake. If the clip won't work we tell you why, and you're never charged."],
    ["Choose and make it", "Pick the muscles, the pauses and a style. Your Reel is ready in about two minutes, with a caption."],
  ];
  return {
    subject: "Welcome to Musclit", preheader: lead, eyebrow: "Welcome", title: "Your first Reel takes three steps",
    content_html: part("paragraph", { text: lead })
      + part("steps", { rows_html: steps.map(([title, text], i) => part("step", { num: `0${i + 1}`, title, text })).join("") })
      + part("button", { label: "Make your first Reel", url })
      + part("link", { label: "Read the filming guide", url: `${appUrl()}/guides/how-to-film-exercise-videos-on-your-phone` }),
    note: "Never a watermark, and we never change your footage: we only add the muscle overlays and cards on top.",
    text: `Welcome to Musclit\n\n${lead}\n\n${steps.map(([t, x], i) => `${i + 1}. ${t}: ${x}`).join("\n")}\n\nMake your first Reel: ${url}${footer()}`,
  };
}

/** After a password reset. A security notice: says what to do if it wasn't them. */
export function passwordChangedEmail(): Email {
  const lead = "Your Musclit password was just changed.";
  const url = `${appUrl()}/forgot`;
  return {
    subject: "Your Musclit password was changed", preheader: lead, eyebrow: "Security", title: "Your password was changed",
    content_html: part("paragraph", { text: lead }) + part("paragraph", { text: "If this was you, there's nothing else to do." })
      + part("button", { label: "Wasn't me: reset it", url }),
    note: "If you didn't change it, reset your password now and reply to this email so we can help.",
    text: `Your password was changed.\n\n${lead}\n\nWasn't you? Reset it now: ${url}${footer()}`,
  };
}

/** A paid single Reel or 90-Reel batch: what they bought, what they paid, what they have now. */
export function reelsAddedEmail(p: { credits: number; amountCents: number; taxCents: number; balance: number }): Email {
  const url = `${appUrl()}/app/new`;
  const lead = p.credits === 1 ? "Thanks! Your Reel is ready to use, and it never expires." : `Thanks! ${reels(p.credits)} are ready to use, and they never expire.`;
  const r: [string, string][] = [[reels(p.credits), money(p.amountCents - p.taxCents)]];
  if (p.taxCents) r.push(["VAT", money(p.taxCents)]);
  return {
    subject: `${reels(p.credits)} added to Musclit`, preheader: lead, eyebrow: "Payment received", title: `${reels(p.credits)} added`,
    content_html: left(p.balance) + part("paragraph", { text: lead }) + rows(r, ["Paid", money(p.amountCents)]) + part("button", { label: "Make a Reel", url }),
    note: "Something wrong with this payment? Reply to this email.",
    text: `${reels(p.credits)} added. You have ${reels(p.balance)} left to use.\n\nPaid ${money(p.amountCents)}.\n\nMake a Reel: ${url}${footer()}`,
  };
}

/** The monthly plan's first payment (Stripe's subscription_create invoice). */
export function planStartedEmail(p: { amountCents: number; balance: number; renewsOn: Date | null }): Email {
  const url = `${appUrl()}/app/new`;
  const lead = "Your monthly plan is on. You get 10 new Reels every month, and any you don't use carry over and never expire.";
  const r: [string, string][] = [["Monthly plan", "10 Reels a month"]];
  if (p.renewsOn) r.push(["Next Reels arrive", day(p.renewsOn)]);
  return {
    subject: "Your Musclit plan is on", preheader: lead, eyebrow: "Monthly plan", title: "Welcome to the monthly plan",
    content_html: left(p.balance) + part("paragraph", { text: lead }) + rows(r, ["Paid today", money(p.amountCents)]) + part("button", { label: "Make a Reel", url }),
    note: "Cancel any time in Settings. You keep every Reel you already have.",
    text: `Your monthly plan is on.\n\n${lead}\n\nYou have ${reels(p.balance)} left. Paid today: ${money(p.amountCents)}.${p.renewsOn ? `\nNext Reels arrive ${day(p.renewsOn)}.` : ""}\n\nMake a Reel: ${url}${footer()}`,
  };
}

/** A monthly renewal (subscription_cycle). */
export function monthlyReelsEmail(p: { amountCents: number; balance: number; renewsOn: Date | null; now?: Date }): Email {
  const url = `${appUrl()}/app/new`;
  const month = (p.now ?? new Date()).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const lead = `Your 10 Reels for ${month} are in. Any you didn't use last month are still there too.`;
  const r: [string, string][] = [["New Reels", "10"]];
  if (p.renewsOn) r.push(["Next Reels arrive", day(p.renewsOn)]);
  return {
    subject: `10 new Reels for ${month}`, preheader: lead, eyebrow: "Monthly plan", title: `Your ${month} Reels are in`,
    content_html: left(p.balance) + part("paragraph", { text: lead }) + rows(r, ["Paid", money(p.amountCents)]) + part("button", { label: "Make a Reel", url }),
    note: "Manage or cancel the plan any time in Settings. Reels never expire.",
    text: `Your ${month} Reels are in. You have ${reels(p.balance)} left.\n\nPaid ${money(p.amountCents)}.\n\nMake a Reel: ${url}${footer()}`,
  };
}

/** The plan ended (cancelled, or payments stopped). */
export function planEndedEmail(p: { balance: number }): Email {
  const lead = p.balance
    ? `Your monthly plan has ended, so no new Reels will arrive and you won't be charged again. You still have ${reels(p.balance)}, and they never expire.`
    : "Your monthly plan has ended, so no new Reels will arrive and you won't be charged again.";
  return {
    subject: "Your Musclit plan has ended", preheader: lead, eyebrow: "Monthly plan", title: "Your plan has ended",
    content_html: (p.balance ? part("stat", { value: String(p.balance), label: "Reels still yours" }) : "") + part("paragraph", { text: lead })
      + part("paragraph", { text: "Want it back? Start the plan again any time, or buy Reels when you need them, from $1.50 each." })
      + part("button", { label: "See plans", url: `${appUrl()}/app/buy` }),
    note: "Didn't mean to cancel? Start the plan again in the app. Nothing is lost.",
    text: `Your plan has ended.\n\n${lead}\n\nSee plans: ${appUrl()}/app/buy${footer()}`,
  };
}

/** A refund (charge.refunded): the money back, and the unused Reels from that purchase that were removed. */
export function refundEmail(p: { amountCents: number; removed: number; balance: number }): Email {
  const lead = `We've refunded ${money(p.amountCents)} to your card. Banks usually take 5 to 10 days to show it.`;
  const r: [string, string][] = [["Refunded to your card", money(p.amountCents)]];
  if (p.removed) r.push(["Unused Reels removed", String(p.removed)]);
  return {
    subject: `Your ${money(p.amountCents)} Musclit refund`, preheader: lead, eyebrow: "Refund", title: "Your refund is on its way",
    content_html: part("paragraph", { text: lead }) + rows(r, ["Reels left", String(p.balance)])
      + part("link", { label: "How refunds work", url: `${appUrl()}/refunds` }),
    note: "Questions about this refund? Reply to this email.",
    text: `Your refund is on its way.\n\n${lead}${p.removed ? `\n${reels(p.removed)} from that purchase were removed.` : ""}\nReels left: ${p.balance}.${footer()}`,
  };
}
