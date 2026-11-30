"use client";
import { useState } from "react";
import { int, pct, secs, usd } from "@/lib/admin/format";

/*
 * Inline-SVG charts for /admin, following the dataviz method: one axis, thin marks with 4px rounded data-ends anchored
 * to the baseline, 2px gaps, recessive grid, a legend for 2+ series, a hover tooltip on every mark, and a table view on
 * every page. Series colours are the validated categorical slots (blue, orange, aqua, violet).
 */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#6a4ce2"] as const;
export type Unit = "usd" | "usd-precise" | "pct" | "int" | "secs";
export type Series = { name: string; values: (number | null)[]; color?: string };

const fmt = (u: Unit, v: number | null) =>
  v === null ? "–" : u === "usd" ? usd(v, { precise: false }) : u === "usd-precise" ? usd(v, { precise: true }) : u === "pct" ? pct(v) : u === "secs" ? secs(v) : int(v);

const W = 720, H = 220, PAD = { l: 56, r: 8, t: 10, b: 26 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v)!;
}

/** Bar with a 4px rounded end away from the baseline (top for positive values, bottom for negative). */
function bar(x: number, y0: number, w: number, y1: number) {
  const r = Math.min(4, w / 2, Math.abs(y1 - y0));
  if (y1 < y0) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {series.map((s, i) => (
        <li key={s.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color ?? SERIES[i] }} />{s.name}</li>
      ))}
    </ul>
  );
}

function Frame({ labels, max, min, unit, children, hover, setHover, tip }: {
  labels: string[]; max: number; min: number; unit: Unit; children: React.ReactNode; hover: number | null; setHover: (i: number | null) => void; tip: React.ReactNode;
}) {
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b, band = iw / Math.max(1, labels.length);
  const y = (v: number) => PAD.t + ih - ((v - min) / (max - min || 1)) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + (max - min) * t);
  const every = Math.ceil(labels.length / 8);
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#d4d1c9" : "#ece9e3"} strokeWidth="1" />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="fill-muted font-mono text-[10px]">{fmt(unit, t)}</text>
          </g>
        ))}
        {labels.map((l, i) => i % every === 0 && (
          <text key={i} x={PAD.l + band * i + band / 2} y={H - 8} textAnchor="middle" className="fill-muted font-mono text-[10px]">{l}</text>
        ))}
        {children}
        {labels.map((_, i) => (
          <rect key={i} x={PAD.l + band * i} y={PAD.t} width={band} height={ih} fill={hover === i ? "rgba(20,20,20,0.04)" : "transparent"}
            onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-2 z-10 min-w-[10rem] rounded-[10px] border border-line bg-card px-3 py-2 text-sm shadow-[0_4px_16px_rgba(0,0,0,0.08)]"
          style={{ left: `${Math.min(70, ((PAD.l + band * hover + band) / W) * 100)}%` }}>
          <p className="font-mono text-[0.7rem] tracking-wider text-muted uppercase">{labels[hover]}</p>
          {tip}
        </div>
      )}
    </div>
  );
}

/** Grouped or stacked bars. Values may be negative (a loss) when not stacked. */
export function BarChart({ labels, series, unit, stacked }: { labels: string[]; series: Series[]; unit: Unit; stacked?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = series.flatMap((s) => s.values.map((v) => v ?? 0));
  const totals = labels.map((_, i) => series.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0));
  const max = niceMax(stacked ? Math.max(0, ...totals) : Math.max(0, ...vals));
  const minRaw = stacked ? 0 : Math.min(0, ...vals);
  const min = minRaw < 0 ? -niceMax(-minRaw) : 0;
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b, band = iw / Math.max(1, labels.length);
  const y = (v: number) => PAD.t + ih - ((v - min) / (max - min || 1)) * ih;
  const groupW = Math.min(band * 0.7, 56), bw = stacked ? groupW : Math.max(2, (groupW - 2 * (series.length - 1)) / series.length);
  return (
    <div>
      <Legend series={series} />
      <Frame labels={labels} max={max} min={min} unit={unit} hover={hover} setHover={setHover}
        tip={series.map((s, k) => (
          <p key={s.name} className="mt-1 flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-[2px]" style={{ background: s.color ?? SERIES[k] }} />{s.name}</span>
            <span className="font-mono tabular">{fmt(unit, hover === null ? null : s.values[hover])}</span>
          </p>
        ))}>
        {labels.map((_, i) => {
          const x0 = PAD.l + band * i + (band - groupW) / 2;
          let acc = 0;
          return series.map((s, k) => {
            const v = s.values[i] ?? 0;
            if (!v) return null;
            const color = s.color ?? SERIES[k];
            if (stacked) {
              const yb = y(acc), yt = y(acc + v);
              acc += v;
              const last = series.slice(k + 1).every((t) => !(t.values[i] ?? 0));
              return last
                ? <path key={k} d={bar(x0, yb, bw, yt)} fill={color} />
                : <rect key={k} x={x0} y={yt + 1} width={bw} height={Math.max(0, yb - yt - 2)} fill={color} />; // 2px gap between segments
            }
            return <path key={k} d={bar(x0 + k * (bw + 2), y(0), bw, y(v))} fill={color} />;
          });
        })}
      </Frame>
    </div>
  );
}

/** Lines with a crosshair; an optional limit line (e.g. the 5% failure-rate alert). */
export function LineChart({ labels, series, unit, limit }: { labels: string[]; series: Series[]; unit: Unit; limit?: { value: number; label: string } }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const max = niceMax(Math.max(limit?.value ?? 0, ...vals, 0) * 1.1);
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b, band = iw / Math.max(1, labels.length);
  const x = (i: number) => PAD.l + band * i + band / 2;
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  return (
    <div>
      <Legend series={series} />
      <Frame labels={labels} max={max} min={0} unit={unit} hover={hover} setHover={setHover}
        tip={series.map((s, k) => (
          <p key={s.name} className="mt-1 flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted"><span className="h-0.5 w-3 rounded" style={{ background: s.color ?? SERIES[k] }} />{s.name}</span>
            <span className="font-mono tabular">{fmt(unit, hover === null ? null : s.values[hover])}</span>
          </p>
        ))}>
        {limit && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(limit.value)} y2={y(limit.value)} stroke="#75736d" strokeDasharray="4 4" strokeWidth="1" />
            <text x={W - PAD.r} y={y(limit.value) - 4} textAnchor="end" className="fill-muted font-mono text-[10px]">{limit.label}</text>
          </g>
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} stroke="#d4d1c9" strokeWidth="1" />}
        {series.map((s, k) => {
          const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)] as const));
          const d = pts.reduce((acc, p, i) => (p ? acc + `${acc && pts[i - 1] ? "L" : "M"}${p[0]},${p[1]}` : acc), "");
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={s.color ?? SERIES[k]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {hover !== null && pts[hover] && <circle cx={pts[hover]![0]} cy={pts[hover]![1]} r="4.5" fill={s.color ?? SERIES[k]} stroke="#fff" strokeWidth="2" />}
            </g>
          );
        })}
      </Frame>
    </div>
  );
}
