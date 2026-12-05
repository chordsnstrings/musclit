import { existsSync } from "node:fs";
import path from "node:path";
import { StyleShowcase } from "@/components/style-showcase";
import { BeforeAfterSlider } from "./media-client";

const PUBLIC = path.join(/* turbopackIgnore: true */ process.cwd(), "public");
export const hasPublic = (p: string) => existsSync(path.join(/* turbopackIgnore: true */ PUBLIC, p));

/** A finished Reel in a phone-shaped frame: the sample video when we have one, else the 8 style stills. */
export function HeroReel({ styles, video = "samples/hero.mp4", poster = "samples/hero.jpg", label = "A finished Musclit Reel: the working muscles light up in red and the video pauses at the key point of a rep", caption = "A real Reel, made by Musclit" }: {
  styles: { id: string; name: string }[]; video?: string; poster?: string; label?: string; caption?: string;
}) {
  if (hasPublic(video)) {
    return (
      <figure className="mx-auto w-full max-w-[19rem]">
        <div className="relative aspect-[9/16] overflow-hidden rounded-[28px] border border-line bg-ink shadow-[0_30px_60px_-30px_rgba(20,20,20,.45)]">
          <video className="absolute inset-0 h-full w-full object-cover" src={`/${video}`} poster={hasPublic(poster) ? `/${poster}` : undefined}
            autoPlay muted loop playsInline preload="metadata" aria-label={label} />
        </div>
        <figcaption className="mt-3 text-center font-mono text-[0.7rem] tracking-wide text-muted uppercase">{caption}</figcaption>
      </figure>
    );
  }
  return <div className="mx-auto grid w-full max-w-[19rem] grid-cols-3"><StyleShowcase styles={styles} /></div>;
}

/** All styles side by side; scrolls sideways on phones. */
export function StyleStrip({ styles }: { styles: { id: string; name: string; blurb: string }[] }) {
  return (
    <ul className="stagger -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
      {styles.map((s) => (
        <li key={s.id} className="w-[46%] flex-none snap-start md:w-auto">
          <div className="aspect-[9/16] overflow-hidden rounded-[18px] border border-line bg-surface">
            <img src={`/samples/${s.id}.jpg`} alt={`A Reel frame in the ${s.name} style`} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]" />
          </div>
          <p className="mt-2.5 font-medium tracking-[-0.01em]">{s.name}</p>
          <p className="text-sm leading-snug text-muted">{s.blurb}</p>
        </li>
      ))}
    </ul>
  );
}

/** The raw frame next to the finished one, when both images exist. */
export function BeforeAfter() {
  if (!hasPublic("samples/before.jpg") || !hasPublic("samples/after.jpg")) return null;
  return <BeforeAfterSlider before="/samples/before.jpg" after="/samples/after.jpg" />;
}
