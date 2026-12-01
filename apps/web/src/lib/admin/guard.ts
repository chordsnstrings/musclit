import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { auth } from "../auth";
import { audit } from "./audit";

type AdminUser = { id: string; email: string; role?: string | null; twoFactorEnabled?: boolean | null; emailVerified?: boolean | null };

/**
 * Bootstrap without database access (production's database only accepts the app): a verified account whose email is
 * in ADMIN_EMAILS (comma-separated, set in App Platform) becomes admin on its first visit to /admin. It still has to
 * set up an authenticator before it sees anything. Removing an email from the list doesn't demote; do that in the DB.
 */
async function promoteIfListed(u: AdminUser) {
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (u.role === "admin" || !u.emailVerified || !list.includes(u.email.toLowerCase())) return u;
  await db.update(schema.user).set({ role: "admin" }).where(eq(schema.user.id, u.id));
  await audit(u, "admin.promoted", u.email, { via: "ADMIN_EMAILS" });
  return { ...u, role: "admin" };
}

/** /admin needs the admin role and an authenticator (TOTP) set up. Non-admins get a plain 404. */
export async function requireAdmin(opts: { allowNo2fa?: boolean } = {}): Promise<AdminUser> {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) redirect("/login?next=/admin");
  const u = await promoteIfListed(s.user as AdminUser);
  if (u.role !== "admin") notFound();
  if (!u.twoFactorEnabled && !opts.allowNo2fa) redirect("/admin/setup-2fa");
  return u;
}

/** Same check for route handlers: null if not allowed. */
export async function adminFromRequest(req: Request): Promise<AdminUser | null> {
  const s = await auth.api.getSession({ headers: req.headers });
  const u = s?.user as AdminUser | undefined;
  return u && u.role === "admin" && u.twoFactorEnabled ? u : null;
}
