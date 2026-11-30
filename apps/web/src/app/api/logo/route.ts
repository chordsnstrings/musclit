import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { deleteObject, putObject } from "@/lib/storage";

const CORNERS = ["top_left", "top_right", "bottom_left", "bottom_right"] as const;
const MAX_BYTES = 5 * 1024 * 1024;

/** Upload a logo (PNG or SVG). SVGs are turned into PNG here, because the video compositor needs pixels. */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail(400, "Choose a PNG or SVG file.");
  if (file.size > MAX_BYTES) return fail(400, "This file is too big. Use a logo under 5 MB.");
  const isSvg = file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
  if (!isSvg && file.type !== "image/png") return fail(400, "Use a PNG or SVG file.");
  let png: Buffer;
  try {
    const input = Buffer.from(await file.arrayBuffer());
    png = await sharp(input, isSvg ? { density: 300 } : {})
      .resize(600, 600, { fit: "inside", withoutEnlargement: !isSvg })
      .png().toBuffer();
  } catch {
    return fail(400, "We couldn't read this file. Try a PNG export of your logo.");
  }
  const key = `logos/${user.id}/${Date.now()}.png`; // a new name per upload, so old previews never show an old logo
  await putObject(key, png, "image/png");
  const old = (user as { logoKey?: string | null }).logoKey;
  await db.update(schema.user).set({ logoKey: key, logoCorner: (user as { logoCorner?: string | null }).logoCorner ?? "top_right" })
    .where(eq(schema.user.id, user.id));
  if (old) await deleteObject(old);
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const corner = (await req.json().catch(() => ({})))?.corner;
  if (!CORNERS.includes(corner)) return fail(400, "Pick a corner.");
  await db.update(schema.user).set({ logoCorner: corner }).where(eq(schema.user.id, user.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const old = (user as { logoKey?: string | null }).logoKey;
  await db.update(schema.user).set({ logoKey: null }).where(eq(schema.user.id, user.id));
  if (old) await deleteObject(old);
  return NextResponse.json({ ok: true });
}
