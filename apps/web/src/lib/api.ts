import "server-only";
import { NextResponse } from "next/server";
import { auth } from "./auth";

export async function apiUser(req: Request) {
  const s = await auth.api.getSession({ headers: req.headers });
  return s?.user.emailVerified ? s.user : null;
}
export const fail = (status: number, message: string) => NextResponse.json({ message }, { status });
