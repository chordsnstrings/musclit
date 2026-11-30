import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JOB_STATUSES } from "@musclit/db/schema";
import { exercises, rules, walkthrough } from "./content";
import { STATUS_TEXT } from "./reels";

const ROOT = path.join(process.cwd(), "../..");

describe("filming walkthrough", () => {
  it.each(exercises().map((e) => [e.id, e] as const))("%s fills every placeholder and has its photos", (_id, ex) => {
    const w = walkthrough(ex);
    expect(w.steps).toHaveLength(6);
    expect(JSON.stringify(w)).not.toMatch(/\{\w+\}/);
    for (const p of [ex.filming.photo, ex.filming.dont_photo, `media/guide/exercises/${ex.id}.png`].filter(Boolean)) {
      expect(existsSync(path.join(ROOT, p as string)), p as string).toBe(true);
    }
  });

  it("every rule has a plain-English title", () => {
    for (const r of rules()) expect(r.title.length).toBeGreaterThan(3);
  });
});

describe("Reel status words", () => {
  it("covers every job status in plain words", () => {
    for (const s of JOB_STATUSES) expect(STATUS_TEXT[s].label).not.toMatch(/job|render|qc/i);
  });
});
