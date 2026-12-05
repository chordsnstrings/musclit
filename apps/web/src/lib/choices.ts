import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Choices } from "@musclit/db/schema";
import { styles } from "./content";

// Check and choose. Mirrors services/worker/src/musclit_worker/choices.py: keep previewKey identical on both sides.

// spin: rep frames where the whole body is in shot, so the 3D turn-around can follow a pause there (D79)
export type Reps = { all: number[]; valid: number[]; pauses: number[]; frames: number; spin?: number[] };
type Plan = { display_name: string; muscles: { id: string; role: string; cue: string }[] };

export const MAX_PAUSES = 3;

export function defaults(plan: Plan, reps: Reps | undefined, hasLogo: boolean): Choices {
  return { name: plan.display_name, muscles: plan.muscles.map((m) => m.id), pauses: reps?.pauses ?? [],
    style: styles()[0]?.id ?? "clean_lab", logo: hasLogo, sound: true, spin: spinAt(reps?.pauses ?? [], reps) };
}

/** The 3D turn-around can follow one of these pauses (the worker uses the first). */
export const spinAt = (pauses: number[], reps: Reps | undefined) => pauses.some((f) => reps?.spin?.includes(f));

export function previewFrame(c: Choices, reps: Reps | undefined) {
  return c.pauses[0] ?? reps?.valid[0] ?? Math.floor((reps?.frames ?? 2) / 2);
}

export function previewKey(userId: string, jobId: string, style: string, c: Choices, frame: number, logoKey: string | null) {
  const logo = c.logo && logoKey ? logoKey : "-";
  const canonical = [c.name, c.muscles.join(","), String(frame), logo].join("|");
  return `work/${userId}/${jobId}/previews/${style}-${createHash("sha1").update(canonical).digest("hex").slice(0, 12)}.jpg`;
}

const schema = z.object({
  name: z.string().trim().min(1).max(40),
  muscles: z.array(z.string()).min(1),
  pauses: z.array(z.number().int()).max(MAX_PAUSES),
  style: z.string(),
  logo: z.boolean(),
  sound: z.boolean(),
  spin: z.boolean().optional().default(false),
});

/** Validate choices against what the analysis found. Returns plain-English errors for the trainer. */
export function validate(input: unknown, plan: Plan, reps: Reps | undefined, hasLogo: boolean):
  { ok: true; choices: Choices } | { ok: false; message: string } {
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, message: p.error.issues[0]?.path[0] === "name" ? "Give the exercise a name (up to 40 letters)." : "Something didn't look right. Refresh and try again." };
  const c = p.data;
  const planIds = plan.muscles.map((m) => m.id);
  if (c.muscles.some((m) => !planIds.includes(m))) return { ok: false, message: "Pick muscles from the list." };
  if (!c.muscles.length) return { ok: false, message: "Leave at least one muscle switched on." };
  const valid = reps?.valid ?? [];
  if (c.pauses.some((f) => !valid.includes(f))) return { ok: false, message: "Pick pauses from your reps." };
  if (valid.length && !c.pauses.length) return { ok: false, message: "Keep at least one pause." };
  if (!styles().some((s) => s.id === c.style)) return { ok: false, message: "Pick one of the styles." };
  return { ok: true, choices: {
    ...c,
    muscles: planIds.filter((id) => c.muscles.includes(id)), // plan order, no duplicates
    pauses: [...new Set(c.pauses)].sort((a, b) => a - b),
    logo: c.logo && hasLogo,
    spin: c.spin && !!reps?.spin?.length,
  } };
}
