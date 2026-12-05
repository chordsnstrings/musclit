import { readFileSync } from "node:fs";
import path from "node:path";
import { PageHead } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({ title: "Credits and licences", description: "Every photo, video and font Musclit uses, who made it and under which licence.", path: "/credits" });

// Generated from media/LICENSES.csv (CLAUDE.md: every file must be in that manifest). Only files people can see are listed;
// internal test clips aren't published.
type Row = { path: string; source_url: string; license: string; author: string };
function rows(): Row[] {
  const text = readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), "../../media/LICENSES.csv"), "utf8");
  const parse = (line: string) => [...line.matchAll(/("([^"]|"")*"|[^,]*)(,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"')).slice(0, -1);
  const [head, ...lines] = text.trim().split("\n");
  const cols = parse(head);
  return lines.map((l) => Object.fromEntries(parse(l).map((v, i) => [cols[i], v])) as Row)
    .filter((r) => r.path.startsWith("media/guide/") || r.path.startsWith("apps/web/public/"));
}

const LICENCE_NAMES: Record<string, string> = {
  "CC0-1.0": "CC0 1.0", "PDM-1.0": "Public Domain Mark 1.0", "PD-USGov": "Public domain (US government work)",
  "Unsplash-License": "Unsplash License", "Pexels-License": "Pexels License", "Mixkit-Free": "Mixkit Stock Video Free License", "CC-BY-4.0": "CC BY 4.0", "CC-BY-2.0": "CC BY 2.0",
};
// The site's fonts plus every font a Reel style can use (services/worker/cards: @fontsource packages). Authors as in
// each font's OFL licence file. All SIL Open Font License 1.1 (CLAUDE.md: OFL only).
const FONTS = [
  ["Geist and Geist Mono", "Vercel"],
  ["Inter", "The Inter Project Authors (Rasmus Andersson)"],
  ["Space Grotesk", "The Space Grotesk Project Authors (Florian Karsten)"],
  ["Barlow Condensed", "The Barlow Project Authors (Jeremy Tribby)"],
  ["Bebas Neue", "The Bebas Neue Project Authors (Dharma Type)"],
  ["Caveat", "The Caveat Project Authors (Impallari Type)"],
  ["Cormorant Garamond", "The Cormorant Project Authors (Catharsis Fonts)"],
  ["Courier Prime", "The Courier Prime Project Authors (Quote-Unquote Apps)"],
  ["DM Serif Display", "Adobe Systems Incorporated and Google LLC"],
  ["Fraunces", "The Fraunces Project Authors (Undercase Type)"],
  ["JetBrains Mono", "The JetBrains Mono Project Authors (JetBrains)"],
  ["Jost", "The Jost Project Authors (indestructible type*)"],
  ["Marcellus", "Brian J. Bonislawsky (Astigmatic)"],
  ["Montserrat", "The Montserrat Project Authors (Julieta Ulanovsky)"],
  ["Nunito", "The Nunito Project Authors (Vernon Adams)"],
].map(([n, by]) => [n, by, "SIL Open Font License 1.1"]);

export default function Credits() {
  const all = rows();
  const ours = all.filter((r) => !r.source_url.startsWith("http"));
  const theirs = all.filter((r) => r.source_url.startsWith("http"));
  return (
    <>
      <PageHead label="Credits" title="Who made what you see." lead="Thank you to the photographers and designers whose work we use. Body maps, diagrams and Reel styles are Musclit's own." />
      <section className="pb-20">
        <div className="mx-auto w-full max-w-4xl px-5 md:px-8">
          <Label>Photos and video ({theirs.length})</Label>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {theirs.map((r) => (
              <li key={r.path} className="grid gap-1 py-3 sm:grid-cols-12 sm:gap-4">
                <span className="truncate font-mono text-xs text-muted sm:col-span-4">{r.path.split("/").pop()}</span>
                <span className="sm:col-span-4">{r.author || "Unknown"}</span>
                <span className="text-muted sm:col-span-4">
                  <a href={r.source_url} rel="nofollow noopener" target="_blank" className="underline decoration-line-2 underline-offset-2 hover:text-ink">{LICENCE_NAMES[r.license] ?? r.license}</a>
                </span>
              </li>
            ))}
          </ul>
          {ours.length > 0 && <p className="mt-4 text-sm text-muted">Plus {ours.length} diagrams and images made by Musclit.</p>}
          <Label className="mt-12">Fonts</Label>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {FONTS.map(([n, by, l]) => <li key={n} className="grid gap-1 py-3 sm:grid-cols-12 sm:gap-4"><span className="sm:col-span-4">{n}</span><span className="sm:col-span-4">{by}</span><span className="text-muted sm:col-span-4">{l}</span></li>)}
          </ul>
          <Label className="mt-12">Software</Label>
          <p className="mt-3 text-sm leading-relaxed text-muted">Pose tracking uses Google&apos;s MediaPipe Pose Landmarker model (Apache License 2.0).
            The 3D body in the 3D spin is built from the MakeHuman base mesh, skeleton and body shapes by the MakeHuman Community (CC0 1.0),
            with muscle regions drawn by Musclit, and is drawn with three.js (MIT License).</p>
        </div>
      </section>
    </>
  );
}
