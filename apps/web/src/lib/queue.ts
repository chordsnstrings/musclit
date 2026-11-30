import "server-only";
import { Queue } from "bullmq";
import IORedis from "ioredis";

const globalForQueue = globalThis as unknown as { analyseQueue?: Queue };
// Consumed by the Python worker (services/worker, musclit-queue). Payload is the contract in AnalyseJob.
export type AnalyseJob = { jobId: string; userId: string; inputKey: string; exerciseId: string | null };

export const analyseQueue =
  globalForQueue.analyseQueue ??
  new Queue<AnalyseJob>("analyse", {
    connection: new IORedis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", { maxRetriesPerRequest: null }),
  });
if (process.env.NODE_ENV !== "production") globalForQueue.analyseQueue = analyseQueue;

export async function enqueueAnalyse(job: AnalyseJob) {
  await analyseQueue.add("analyse", job, { jobId: job.jobId, attempts: 2, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 500 });
}
