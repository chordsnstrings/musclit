import { describe, expect, it } from "vitest";
import type { Choices } from "@musclit/db/schema";
import { defaults, previewKey, validate } from "./choices";

const plan = { display_name: "Lat Pulldown", muscles: [
  { id: "lats", role: "primary", cue: "" }, { id: "biceps", role: "secondary", cue: "" }, { id: "traps", role: "assist", cue: "" }] };
const reps = { all: [30, 90, 150, 210], valid: [30, 90, 150], pauses: [30, 90], frames: 240 };
const base: Choices = { name: "Lat Pulldown", muscles: ["lats", "biceps"], pauses: [30, 90], style: "clean_lab", logo: true, sound: true };

describe("previewKey", () => {
  it("matches the worker (services/worker tests/test_pipeline.py uses the same cases)", () => {
    expect(previewKey("u1", "j1", "clean_lab", base, 30, "logos/u1/1.png")).toBe("work/u1/j1/previews/clean_lab-5d0c1f0678bd.jpg");
    expect(previewKey("u1", "j1", "scoreboard", { ...base, logo: false }, 30, "logos/u1/1.png")).toBe("work/u1/j1/previews/scoreboard-08c6a7072c49.jpg");
  });
});

describe("validate choices", () => {
  it("accepts good choices and normalises order", () => {
    const v = validate({ ...base, muscles: ["biceps", "lats"], pauses: [90, 30] }, plan, reps, true);
    expect(v).toEqual({ ok: true, choices: { ...base, muscles: ["lats", "biceps"], pauses: [30, 90], spin: false } });
  });
  it("keeps the 3D spin only when the analysis offered it (D79)", () => {
    const withSpin = { ...reps, spin: [90] };
    expect(validate({ ...base, spin: true }, plan, withSpin, true)).toMatchObject({ ok: true, choices: { spin: true } });
    expect(validate({ ...base, spin: true }, plan, reps, true)).toMatchObject({ ok: true, choices: { spin: false } });
    expect(defaults(plan, withSpin, false).spin).toBe(true); // a default pause (90) shows the whole body
    expect(defaults(plan, { ...reps, spin: [150] }, false).spin).toBe(false);
  });
  it("rejects muscles, pauses and styles that aren't offered", () => {
    expect(validate({ ...base, muscles: ["quads"] }, plan, reps, true).ok).toBe(false);
    expect(validate({ ...base, muscles: [] }, plan, reps, true).ok).toBe(false);
    expect(validate({ ...base, pauses: [210] }, plan, reps, true).ok).toBe(false); // last rep: too close to the end
    expect(validate({ ...base, pauses: [30, 90, 150, 30] }, plan, reps, true).ok).toBe(false);
    expect(validate({ ...base, style: "neon" }, plan, reps, true).ok).toBe(false);
    expect(validate({ ...base, name: "  " }, plan, reps, true)).toEqual({ ok: false, message: "Give the exercise a name (up to 40 letters)." });
  });
  it("switches the logo off when there's no logo", () => {
    const v = validate(base, plan, reps, false);
    expect(v.ok && v.choices.logo).toBe(false);
  });
});
