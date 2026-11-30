import "server-only";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

// Single sources: packages/content/filming-guide.yaml (rules, walkthrough) and packages/catalogue/catalogue.yaml
// (exercises with their exact filming spec). Mirrors scripts/content/walkthrough.py.
const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "../..");
// The YAML files are listed in next.config.ts outputFileTracingIncludes, so the bundler needn't trace these reads.
const read = (rel: string) => parse(readFileSync(path.join(/* turbopackIgnore: true */ ROOT, rel), "utf8"));

type View = "side" | "back" | "front";
type Height = "low" | "bench" | "hip" | "chest" | "shoulder_seated";
export type Filming = { view: View; height: Height; distance_m: string; tip: string; photo: string | null; dont_photo: string | null; one_arm?: boolean };
export type Exercise = { id: string; name: string; group: string; filming: Filming; muscles: { id: string; role: string; cue: string }[] };
type Step = { id: string; title: string; say: string; why: string; media?: string[]; once?: boolean };
type Guide = {
  walkthrough: {
    title: string; intro: string; steps: Step[]; checklist_title: string; checklist: string[]; expectations: string[];
    phrases: { view_sentence: Record<View, string>; view_short: Record<View, string>; height_sentence: Record<Height, string>; height_short: Record<Height, string> };
  };
  rules: { id: string; title: string; do: string; dont: string; onboarding: boolean; walkthrough_step: string; media: { do: string[]; dont: string[] } }[];
};
type Catalogue = { muscles: Record<string, { name: string; short: string }>; exercises: Record<string, Omit<Exercise, "id">> };

let cache: { guide: Guide; cat: Catalogue } | null = null;
function load() {
  if (!cache || process.env.NODE_ENV !== "production") {
    cache = { guide: read("packages/content/filming-guide.yaml"), cat: read("packages/catalogue/catalogue.yaml") };
  }
  return cache;
}

/** media/guide/x.jpg -> /guide/x.jpg (served from public/guide in dev, the CDN in production). */
export const mediaUrl = (p: string | null | undefined) => (p ? "/" + p.replace(/^media\//, "") : null);

export function exercises(): Exercise[] {
  const { cat } = load();
  return Object.entries(cat.exercises).map(([id, e]) => ({ id, ...e }));
}

export function exercise(id: string): Exercise | null {
  const e = load().cat.exercises[id];
  return e ? { id, ...e } : null;
}

export function muscleName(id: string) {
  return load().cat.muscles[id]?.short ?? id;
}

function values(ex: Exercise) {
  const { guide, cat } = load();
  const ph = guide.walkthrough.phrases;
  const f = ex.filming;
  const prim = ex.muscles.filter((m) => m.role === "primary").map((m) => cat.muscles[m.id].short.toLowerCase());
  const primary = prim.length < 3 ? prim.join(" and ") : `${prim.slice(0, -1).join(", ")} and ${prim.at(-1)}`;
  return {
    exercise: ex.name, exercise_id: ex.id, tip: f.tip, distance: f.distance_m.replace("-", " to "),
    view_sentence: ph.view_sentence[f.view], view_short: ph.view_short[f.view],
    height_sentence: ph.height_sentence[f.height], height_short: ph.height_short[f.height], primary_muscles: primary,
  } as Record<string, string>;
}

const fill = (t: string, v: Record<string, string>) =>
  t.replace(/\{(\w+)\}/g, (_, k: string) => {
    if (!(k in v)) throw new Error(`walkthrough placeholder {${k}} has no value`);
    return v[k];
  });

export function walkthrough(ex: Exercise) {
  const w = load().guide.walkthrough;
  const v = values(ex);
  return {
    title: fill(w.title, v),
    intro: w.intro,
    steps: w.steps.map((s, i) => ({
      n: i + 1, id: s.id, title: fill(s.title, v), say: fill(s.say.trim(), v), why: fill(s.why, v), once: !!s.once,
      media: (s.media ?? []).map((m) => mediaUrl(fill(m, v))!),
    })),
    checklistTitle: w.checklist_title,
    checklist: w.checklist.map((c) => fill(c, v)),
    expectations: w.expectations,
    angleTag: `${v.view_short} · phone ${v.height_short}`,
    card: mediaUrl(`media/guide/exercises/${ex.id}.png`)!,
    photo: mediaUrl(ex.filming.photo),
    dontPhoto: mediaUrl(ex.filming.dont_photo),
  };
}

export function rules() {
  return load().guide.rules;
}

export type StyleInfo = { id: string; name: string; blurb: string };
/** Reel styles: one folder per style in packages/styles (adding a folder adds a style, no code changes). */
export function styles(): StyleInfo[] {
  const dir = path.join(/* turbopackIgnore: true */ ROOT, "packages/styles");
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(dir, d.name, "style.yaml")))
    .map((d) => {
      const s = read(`packages/styles/${d.name}/style.yaml`) as { id?: string; name: string; blurb?: string };
      return { id: d.name, name: s.name, blurb: s.blurb ?? "" };
    })
    .sort((a, b) => (a.id === DEFAULT_STYLE ? -1 : b.id === DEFAULT_STYLE ? 1 : a.name.localeCompare(b.name)));
}
export const DEFAULT_STYLE = "clean_lab"; // matches services/worker choices.DEFAULT_STYLE

export function muscle(id: string) {
  return load().cat.muscles[id] ?? { name: id, short: id };
}
