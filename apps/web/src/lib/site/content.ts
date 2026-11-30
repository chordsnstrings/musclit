import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { exercises, muscle, type Exercise } from "@/lib/content";

// Marketing content (D62): researched once into packages/content/site/*.yaml and read at build time.
// Pages are static, so a missing file just means fewer pages, never a broken build.
const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "../..");
function read<T>(name: string, fallback: T): T {
  const p = path.join(/* turbopackIgnore: true */ ROOT, "packages/content/site", name);
  return existsSync(p) ? ((parse(readFileSync(p, "utf8")) as T) ?? fallback) : fallback;
}

export type Source = { title: string; publisher?: string; url: string };
export type QA = { q: string; a: string };
export type ExerciseCopy = {
  answer: string; intro?: string; muscles?: Record<string, string>; steps?: string[];
  mistakes?: { mistake: string; fix: string }[]; filming?: string; caption?: string; hashtags?: string[];
  faq?: QA[]; sources?: Source[]; notes?: string;
};
export type Hub = {
  name: string; muscles: string[]; answer: string; intro?: string; muscle_notes?: Record<string, string>;
  training_tips?: string[]; posting_tips?: string[]; faq?: QA[]; sources?: Source[];
};
export type Section = { heading: string; body: string };
export type Guide = { title: string; description: string; answer: string; sections: Section[]; checklist?: string[]; faq?: QA[]; sources?: Source[] };
export type Comparison = {
  name: string; title: string; description: string; answer: string; checked?: string;
  rows: { feature: string; musclit: string; other: string }[]; sections?: Section[]; choose_other?: string[]; faq?: QA[]; sources?: Source[];
};
type Range = { low: number; high: number; currency?: string; note?: string; sources?: Source[] } | null;
export type Research = { editor_price_per_reel?: Range; manual_minutes?: Range };

export const slug = (id: string) => id.replace(/_/g, "-");

export function exerciseCopy(): Record<string, ExerciseCopy> {
  return { ...read("exercises-1.yaml", {}), ...read("exercises-2.yaml", {}) };
}

/** Exercises that have researched copy, with their catalogue data. */
export function siteExercises(): (Exercise & { slug: string; copy: ExerciseCopy | null })[] {
  const copy = exerciseCopy();
  return exercises().map((e) => ({ ...e, slug: slug(e.id), copy: copy[e.id] ?? null }));
}
export const siteExercise = (s: string) => siteExercises().find((e) => e.slug === s) ?? null;

export const hubs = (): Record<string, Hub> => read("hubs.yaml", {});
export const guides = (): Record<string, Guide> => read("guides.yaml", {});
export const comparisons = (): Record<string, Comparison> => read("compare.yaml", {});
export const research = (): Research => read("research.yaml", {});

/** Exercises that train any of the hub's muscles, primary movers first. */
export function hubExercises(h: Hub) {
  const rank = { primary: 0, secondary: 1, assist: 2 } as Record<string, number>;
  return siteExercises()
    .map((e) => ({ e, best: Math.min(...e.muscles.filter((m) => h.muscles.includes(m.id)).map((m) => rank[m.role] ?? 3)) }))
    .filter((x) => Number.isFinite(x.best))
    .sort((a, b) => a.best - b.best || a.e.name.localeCompare(b.e.name))
    .map(({ e, best }) => ({ ...e, role: (["primary", "secondary", "assist"][best] ?? "assist") as string }));
}

/** Hubs a muscle belongs to (for links from exercise pages). */
export function hubsFor(muscleIds: string[]) {
  return Object.entries(hubs()).filter(([, h]) => h.muscles.some((m) => muscleIds.includes(m))).map(([s, h]) => ({ slug: s, name: h.name }));
}

export const muscleLabel = (id: string) => muscle(id).name;
