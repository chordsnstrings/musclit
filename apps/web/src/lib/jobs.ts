import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import type { Reps } from "./choices";

export async function ownedJob(userId: string, id: string) {
  const [job] = await db.select().from(schema.jobs).where(and(eq(schema.jobs.id, id), eq(schema.jobs.userId, userId)));
  return job ?? null;
}

export type Job = NonNullable<Awaited<ReturnType<typeof ownedJob>>>;
export type JobPlan = { display_name: string; caption: string; hashtags: string[]; muscles: { id: string; role: string; cue: string }[] };

export const planOf = (job: Job) => job.plan as JobPlan | null;
export const repsOf = (job: Job) => ((job.analysis as { reps?: Reps } | null)?.reps);
export const CAN_CHOOSE = new Set(["review", "qc_warning"]);
