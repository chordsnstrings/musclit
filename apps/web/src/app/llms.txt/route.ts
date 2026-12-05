import { PLANS } from "@/lib/billing/plans";
import { exercises } from "@/lib/content";
import { comparisons, guides, hubs, siteExercises } from "@/lib/site/content";
import { PERSONAS } from "@/lib/site/copy";
import { abs } from "@/lib/site/seo";

export const dynamic = "force-static";

// /llms.txt (llmstxt.org): a plain summary and index for AI assistants.
export function GET() {
  const p = (k: keyof typeof PLANS) => `$${(PLANS[k].priceCents / 100).toFixed(2)}`;
  const list = (items: [string, string][]) => items.map(([t, u]) => `- [${t}](${abs(u)})`).join("\n");
  const body = `# Musclit

> Musclit turns a phone video of one gym exercise into a 1080×1920 Instagram Reel with the working muscles lit up in red and tracked to the body, freeze-frame pauses at the key point of each rep, cards with a coaching cue, an end summary and a suggested caption with hashtags. Built for personal trainers, gym owners and fitness creators.

- Pricing: ${p("single")} per Reel; ${p("batch")} for 90 Reels ($1.50 each); ${p("plan")} a month for 10 Reels. Reels never expire. No free tier, but a free automatic quality check runs before you pay, and you pay only after reviewing the plan.
- Optional 3D spin (same price): at one pause the Reel circles a 3D body posed like the trainer, with the working muscles lit up. Offered when the whole body is in shot; the Reel takes about a minute longer to make.
- Never a watermark; optional own logo. Footage is never altered (no filters, colour or blur changes).
- Limits: one exercise and one person per clip, up to 60 seconds and 200 MB (MP4 or MOV). Any exercise: ${exercises().length} have their own filming guide and tuned settings, and “Something else” covers the rest (the AI names the exercise and muscles). English only. You download the MP4 and post it yourself.
- It's a web app (installable PWA) for iPhone and Android; filming uses the phone's own camera app.

## Product
${list([["Home", "/"], ["How it works", "/how-it-works"], ["Pricing", "/pricing"], ["Styles", "/styles"], ["Questions", "/faq"], ...PERSONAS.map((x) => [x.name, `/for/${x.slug}`] as [string, string])])}

## Exercises (muscles worked, form, filming angle)
${list(siteExercises().filter((e) => e.copy).map((e) => [e.name, `/exercises/${e.slug}`]))}

## Muscle guides
${list(Object.entries(hubs()).map(([s, h]) => [h.name, `/muscles/${s}`]))}

## Guides
${list(Object.entries(guides()).map(([s, g]) => [g.title, `/guides/${s}`]))}

## Comparisons
${list(Object.entries(comparisons()).map(([s, c]) => [`Musclit vs ${c.name}`, `/compare/${s}`]))}

## Tools
${list([["Free body-map maker", "/tools/body-map"]])}
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
