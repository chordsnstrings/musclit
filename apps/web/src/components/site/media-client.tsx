"use client";
import { useRef, useState } from "react";

/** Drag (or use the arrow keys) to compare the raw clip with the finished Reel. */
export function BeforeAfterSlider({ before, after }: { before: string; after: string }) {
  const [x, setX] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setX(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <figure className="mx-auto w-full max-w-[22rem]">
      <div ref={box} className="relative aspect-[9/16] touch-none overflow-hidden rounded-[24px] border border-line bg-ink select-none"
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); move(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}>
        <img src={after} alt="The finished Reel: muscles lit up in red with a card" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>
          <img src={before} alt="The raw clip from a phone" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        </div>
        <span className="absolute top-3 left-3 rounded-full bg-paper/90 px-2.5 py-1 font-mono text-[0.65rem] tracking-wide uppercase">Your clip</span>
        <span className="absolute top-3 right-3 rounded-full bg-ink/80 px-2.5 py-1 font-mono text-[0.65rem] tracking-wide text-paper uppercase">Your Reel</span>
        <div className="absolute inset-y-0 w-px bg-paper" style={{ left: `${x}%` }}>
          <div role="slider" tabIndex={0} aria-label="Compare your clip and your Reel" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(x)}
            onKeyDown={(e) => { if (e.key === "ArrowLeft") setX((v) => Math.max(0, v - 5)); if (e.key === "ArrowRight") setX((v) => Math.min(100, v + 5)); }}
            className="absolute top-1/2 left-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize place-items-center rounded-full bg-paper text-ink shadow-lg">
            <span aria-hidden className="text-sm">‹ ›</span>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm text-muted">Drag to compare. The footage itself is never changed.</figcaption>
    </figure>
  );
}
