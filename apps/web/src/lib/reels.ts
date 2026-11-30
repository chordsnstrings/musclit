import type { JobStatus } from "@musclit/db/schema";

/** Plain words for every job state (never "job", "render" or "QC" in the UI). */
export const STATUS_TEXT: Record<JobStatus, { label: string; tone: "work" | "ok" | "warn" | "bad" | "muted" }> = {
  created: { label: "Uploading…", tone: "work" },
  uploaded: { label: "Checking your video…", tone: "work" },
  analysing: { label: "Checking your video…", tone: "work" },
  review: { label: "Ready to check and choose", tone: "ok" },
  qc_warning: { label: "Ready, with tips to improve", tone: "warn" },
  rejected: { label: "Needs a new video", tone: "bad" },
  awaiting_payment: { label: "Waiting for payment", tone: "warn" },
  queued: { label: "Making your Reel…", tone: "work" },
  rendering: { label: "Making your Reel…", tone: "work" },
  done: { label: "Ready to post", tone: "ok" },
  failed: { label: "Something went wrong (not charged)", tone: "bad" },
  expired: { label: "Expired", tone: "muted" },
};
export const WORKING = new Set<JobStatus>(["created", "uploaded", "analysing", "queued", "rendering"]);

/** Worker stage ids (services/worker queue_worker.py) in plain words. */
export const STAGE_TEXT: Record<string, string> = {
  downloading: "Getting your video",
  tracking: "Finding your body points",
  checking: "Checking the angle and the light",
  planning: "Working out the muscles",
  previews: "Drawing the style previews",
  preparing: "Getting your Reel ready",
  drawing: "Drawing the muscles and cards",
  saving: "Saving your Reel",
  retrying: "Trying again",
};

/** Order of the stages the progress screen ticks off. */
export const CHECK_STAGES = ["downloading", "tracking", "checking", "planning", "previews"];
export const MAKE_STAGES = ["preparing", "drawing", "saving"];
