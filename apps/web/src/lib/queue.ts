import "server-only";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { Choices } from "@musclit/db/schema";

// Consumed by the Python worker (services/worker, musclit-queue). The payload types are the contract.
export type AnalyseJob = { jobId: string; userId: string; inputKey: string; exerciseId: string | null };
export type PreviewJob = { jobId: string; userId: string; style: string; choices: Choices; key: string };
export type RenderJob = { jobId: string; userId: string };

type Queues = { analyse: Queue<AnalyseJob>; preview: Queue<PreviewJob>; render: Queue<RenderJob> };
const g = globalThis as unknown as { musclitQueues?: Queues };

function queues(): Queues {
  if (g.musclitQueues) return g.musclitQueues;
  const connection = new IORedis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", { maxRetriesPerRequest: null });
  const q = {
    analyse: new Queue<AnalyseJob>("analyse", { connection }),
    preview: new Queue<PreviewJob>("preview", { connection }),
    render: new Queue<RenderJob>("render", { connection }),
  };
  if (process.env.NODE_ENV !== "production") g.musclitQueues = q; // survive dev hot reloads
  return q;
}

export async function enqueueAnalyse(job: AnalyseJob) {
  await queues().analyse.add("analyse", job, { jobId: job.jobId, attempts: 2, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 500 });
}

/** One preview per key: asking twice for the same look while it's being made adds nothing. */
export async function enqueuePreview(job: PreviewJob) {
  const id = job.key.replace(/[^\w-]/g, "_");
  await queues().preview.add("preview", job, { jobId: id, attempts: 1, removeOnComplete: true, removeOnFail: true });
}

export async function enqueueRender(job: RenderJob) {
  // Unique id per attempt to make, so "Try again" after a failure queues a fresh job.
  await queues().render.add("render", job, { jobId: `${job.jobId}-${Date.now()}`, attempts: 2, backoff: { type: "exponential", delay: 10000 }, removeOnComplete: 500 });
}
