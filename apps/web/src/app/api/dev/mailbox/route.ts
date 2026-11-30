import { readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DEV_MAILBOX } from "@/lib/email";

// Development and e2e tests only: the latest code sent to an address when no email service is configured.
export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production" || process.env.RESEND_API_KEY) return new NextResponse(null, { status: 404 });
  const email = new URL(req.url).searchParams.get("email")?.toLowerCase() ?? "";
  try {
    return NextResponse.json(JSON.parse(readFileSync(path.join(DEV_MAILBOX, `${email}.json`), "utf8")));
  } catch {
    return NextResponse.json({ message: "No mail yet" }, { status: 404 });
  }
}
