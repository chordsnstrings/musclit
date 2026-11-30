"use client";
import { useEffect, useState } from "react";

/** The 8 styles on one real photo, cross-fading every few seconds. Tap to pause (and tap again to carry on). */
export function StyleShowcase({ styles }: { styles: { id: string; name: string }[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % styles.length), 2600);
    return () => clearInterval(t);
  }, [paused, styles.length]);
  const s = styles[i];
  return (
    <figure className="col-span-3">
      <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the style preview" : "Pause the style preview"}
        className="relative block aspect-[9/16] w-full overflow-hidden rounded-[20px] border border-line bg-surface">
        {styles.map((st, k) => (
          <img key={st.id} src={`/samples/${st.id}.jpg`} alt={k === i ? `A finished Reel in the ${st.name} style: a lat pulldown with the lats lit up in red` : ""}
            loading={k < 2 ? "eager" : "lazy"}
            className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-[var(--ease-out-soft)] ${k === i ? "scale-100 opacity-100" : "scale-[1.02] opacity-0"}`} />
        ))}
      </button>
      <figcaption className="mt-3 flex items-center justify-between">
        <span key={s.id} className="font-medium tracking-[-0.01em] animate-fade">{s.name}</span>
        <span className="flex items-center gap-1.5" aria-hidden>
          {styles.map((st, k) => <span key={st.id} className={`h-1 rounded-full transition-all duration-500 ${k === i ? "w-5 bg-ink" : "w-1.5 bg-line-2"}`} />)}
        </span>
      </figcaption>
    </figure>
  );
}
