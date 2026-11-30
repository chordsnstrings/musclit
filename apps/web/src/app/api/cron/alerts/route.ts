import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { checkAlerts } from "@/lib/admin/alerts";

/** Run the alert checks. Called every 15 minutes by the server's cron: curl -X POST -H "Authorization: Bearer $CRON_SECRET". */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) return fail(401, "Unauthorised.");
  return NextResponse.json(await checkAlerts());
}
