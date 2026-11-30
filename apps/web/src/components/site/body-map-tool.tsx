"use client";
import { useRef, useState } from "react";
import { Button, Label } from "@/components/ui";
import { BodyMap, type Level } from "./body-map";

type Preset = { id: string; name: string; levels: Record<string, Level> };
const NEXT: Record<string, Level | undefined> = { none: "primary", primary: "secondary", secondary: "assist", assist: undefined };
const FORMATS = { story: { w: 1080, h: 1920, label: "Story 1080×1920" }, post: { w: 1080, h: 1350, label: "Post 1080×1350" } } as const;

/** Free tool: tap muscles (or pick a lift), then save a branded body-map image for a post or story. */
export function BodyMapTool({ presets, names }: { presets: Preset[]; names: Record<string, string> }) {
  const [levels, setLevels] = useState<Record<string, Level | undefined>>(presets[0]?.levels ?? {});
  const [title, setTitle] = useState(presets[0]?.name ?? "Muscles worked");
  const [dark, setDark] = useState(false);
  const [format, setFormat] = useState<keyof typeof FORMATS>("post");
  const [busy, setBusy] = useState(false);
  const svgBox = useRef<HTMLDivElement>(null);

  const toggle = (m: string) => setLevels((l) => ({ ...l, [m]: NEXT[l[m] ?? "none"] }));
  const pick = (id: string) => { const p = presets.find((x) => x.id === id); if (p) { setLevels(p.levels); setTitle(p.name); } };
  const on = Object.entries(levels).filter(([, v]) => v) as [string, Level][];

  async function save() {
    const svg = svgBox.current?.querySelector("svg");
    if (!svg) return;
    setBusy(true);
    try {
      const { w, h } = FORMATS[format];
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      const ink = dark ? "#f7f6f2" : "#141414", paper = dark ? "#0d1421" : "#f7f6f2", muted = dark ? "#94a3b8" : "#625f59";
      ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);
      const font = getComputedStyle(document.body).fontFamily;
      ctx.fillStyle = muted; ctx.font = `500 30px ${font}`; ctx.fillText("MUSCLES WORKED", 80, 140);
      ctx.fillStyle = ink; ctx.font = `600 84px ${font}`;
      wrap(ctx, title || "Muscles worked", 80, 240, w - 160, 92);
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
      await img.decode();
      const mapW = w - 160, mapH = mapW * (240 / 250), top = format === "story" ? 520 : 380;
      ctx.drawImage(img, 80, top, mapW, mapH);
      ctx.font = `500 30px ${font}`;
      let y = top + mapH + 80;
      for (const lv of ["primary", "secondary", "assist"] as const) {
        const list = on.filter(([, v]) => v === lv).map(([m]) => names[m] ?? m);
        if (!list.length || y > h - 140) continue;
        ctx.fillStyle = "#ff2d2d"; ctx.globalAlpha = { primary: 1, secondary: 0.62, assist: 0.32 }[lv];
        ctx.beginPath(); ctx.arc(92, y - 10, 12, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = ink; ctx.fillText(`${lv[0].toUpperCase()}${lv.slice(1)}: ${list.join(", ")}`, 124, y);
        y += 56;
      }
      ctx.fillStyle = muted; ctx.font = `500 26px ${font}`; ctx.fillText("Made with musclit.com", 80, h - 70);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) return;
      const file = new File([blob], `${(title || "body-map").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title }).catch(() => {});
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); URL.revokeObjectURL(a.href); }
    } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-8 grid-cols-1 md:grid-cols-12">
      <div className="md:col-span-7">
        <div ref={svgBox} className={`rounded-[24px] border p-6 transition-colors duration-500 ${dark ? "border-ink bg-[#0d1421]" : "border-line bg-card"}`}>
          <BodyMap levels={levels} onToggle={toggle} dark={dark} className="w-full" title="Tap a muscle to highlight it" />
        </div>
        <p className="mt-3 text-sm text-muted">Tap a muscle: once for primary, again for secondary, again for assist, once more to clear.</p>
      </div>
      <div className="space-y-6 md:col-span-5">
        <label className="block">
          <Label>Start from a lift</Label>
          <select onChange={(e) => pick(e.target.value)} defaultValue={presets[0]?.id} className="mt-2 w-full rounded-[12px] border border-line-2 bg-card px-3 py-3 text-base">
            {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="block">
          <Label>Title</Label>
          <input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} className="mt-2 w-full rounded-[12px] border border-line-2 bg-card px-3 py-3 text-base" />
        </label>
        <div>
          <Label>Muscles</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.keys(names).map((m) => (
              <button key={m} type="button" onClick={() => toggle(m)} aria-pressed={!!levels[m]}
                className={`press rounded-full border px-3 py-1.5 text-sm transition-colors ${levels[m] ? "border-brand bg-brand/10 text-brand-ink" : "border-line-2 bg-card"}`}>
                {names[m]}{levels[m] ? ` · ${levels[m]}` : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><Label>Size</Label>
            <select value={format} onChange={(e) => setFormat(e.target.value as keyof typeof FORMATS)} className="mt-2 w-full rounded-[12px] border border-line-2 bg-card px-3 py-3 text-base">
              {Object.entries(FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
            </select>
          </label>
          <label className="block"><Label>Look</Label>
            <select value={dark ? "dark" : "light"} onChange={(e) => setDark(e.target.value === "dark")} className="mt-2 w-full rounded-[12px] border border-line-2 bg-card px-3 py-3 text-base">
              <option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </label>
        </div>
        <Button type="button" onClick={save} busy={busy} disabled={busy || !on.length}>Save image</Button>
      </div>
    </div>
  );
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > max && line) { ctx.fillText(line, x, y); line = word; y += lh; } else line = test;
  }
  ctx.fillText(line, x, y);
}
