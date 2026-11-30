import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "../auth";

type AdminUser = { id: string; email: string; role?: string | null; twoFactorEnabled?: boolean | null };

/** /admin needs the admin role and an authenticator (TOTP) set up. Non-admins get a plain 404. */
export async function requireAdmin(opts: { allowNo2fa?: boolean } = {}): Promise<AdminUser> {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) redirect("/login?next=/admin");
  const u = s.user as AdminUser;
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
