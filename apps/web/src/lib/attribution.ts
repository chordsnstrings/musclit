import "server-only";
import { db, schema } from "@musclit/db";

// First-touch attribution (D62). The marketing pages store {l, r, s, m, c} in the ml_src cookie (chrome-client Track);
// the sign-up form stores the button it came from in ml_cta. Saved once, when the account is created.
const clip = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : null);

function cookie(header: string, name: string) {
  const m = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return null; }
}

export async function recordSignupSource(userId: string, cookieHeader: string | null | undefined) {
  if (!cookieHeader) return;
  let src: Record<string, unknown> = {};
  try { src = JSON.parse(cookie(cookieHeader, "ml_src") ?? "{}"); } catch { /* ignore a bad cookie */ }
  const cta = clip(cookie(cookieHeader, "ml_cta"), 60);
  if (!Object.keys(src).length && !cta) return;
  await db.insert(schema.signupSources).values({
    userId, landing: clip(src.l, 120), referrer: clip(src.r, 80), utmSource: clip(src.s, 60), utmMedium: clip(src.m, 60), utmCampaign: clip(src.c, 80), cta,
  }).onConflictDoNothing().catch((e) => console.error("[attribution]", e.message));
}
