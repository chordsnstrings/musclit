import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.emailVerified) redirect(`/verify?email=${encodeURIComponent(s.user.email)}`);
  return s.user;
}
