import type { MetadataRoute } from "next";
import { comparisons, guides, hubs, siteExercises } from "@/lib/site/content";
import { PERSONAS } from "@/lib/site/copy";
import { abs, CONTENT_UPDATED } from "@/lib/site/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const at = new Date(CONTENT_UPDATED);
  const page = (p: string, priority: number): MetadataRoute.Sitemap[number] => ({ url: abs(p), lastModified: at, priority });
  return [
    page("/", 1), page("/pricing", 0.9), page("/how-it-works", 0.8), page("/styles", 0.7), page("/faq", 0.6),
    ...PERSONAS.map((p) => page(`/for/${p.slug}`, 0.8)),
    page("/exercises", 0.7), ...siteExercises().filter((e) => e.copy).map((e) => page(`/exercises/${e.slug}`, 0.7)),
    page("/muscles", 0.6), ...Object.keys(hubs()).map((s) => page(`/muscles/${s}`, 0.6)),
    page("/guides", 0.6), ...Object.keys(guides()).map((s) => page(`/guides/${s}`, 0.6)),
    page("/compare", 0.6), ...Object.keys(comparisons()).map((s) => page(`/compare/${s}`, 0.6)),
    page("/tools/body-map", 0.7), page("/credits", 0.2), page("/terms", 0.2), page("/privacy", 0.2), page("/refunds", 0.2),
  ];
}
