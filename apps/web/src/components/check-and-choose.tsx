"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Choices } from "@musclit/db/schema";
import { Button, Notice } from "./ui";

export type ChooseData = {
  id: string;
  status: string;
  choices: Choices;
  muscles: { id: string; role: string; name: string }[];
  reps: { frame: number; thumb: string }[]; // rep extremes we can pause on
  repCount: number;
  allReps: number[];
  styles: { id: string; name: string; blurb: string; preview: string }[];
  hasLogo: boolean;
  billing: boolean;
  warnings: { code: string; message: string; title: string | null; photo: string | null }[];
  redo: string;
};

const MAX_PAUSES = 3;
const look = (c: Choices) => [c.name.trim(), c.muscles.join(","), c.pauses[0] ?? "", c.logo].join("|"); // what a preview shows

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between py-3 text-left">
      <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <span className={`relative h-8 w-14 flex-none rounded-full transition ${on ? "bg-ink" : "bg-line"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-7" : "left-1"}`} />
      </span>
    </button>
  );
}

/** Rename, muscles on/off, pauses Earlier / Later, style with a live preview, logo and sound, then Make my Reel. */
export function CheckAndChoose({ data }: { data: ChooseData }) {
  const router = useRouter();
  const [c, setC] = useState<Choices>(data.choices);
  const [firstLook] = useState(() => look(data.choices)); // the look the worker pre-drew for every style
  const [previews, setPreviews] = useState<Record<string, string>>(
    () => Object.fromEntries(data.styles.map((s) => [`${s.id}@${firstLook}`, s.preview])));
  const [gaveUp, setGaveUp] = useState<string | null>(null); // a preview we couldn't get (keep the last image)
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const thumbs = useMemo(() => new Map(data.reps.map((r) => [r.frame, r.thumb])), [data.reps]);
  const valid = data.reps.map((r) => r.frame);
  const set = (patch: Partial<Choices>) => { setError(null); setC((p) => ({ ...p, ...patch })); };

  // Live preview of the chosen style: ask the worker for a fresh frame whenever what it shows changes.
  const want = `${c.style}@${look(c)}`;
  const have = previews[want];
  useEffect(() => {
    if (have || !c.name.trim() || !c.muscles.length) return;
    let stop = false;
    const t = setTimeout(async () => {
      for (let i = 0; i < 30 && !stop; i++) {
        const r = await fetch(`/api/reels/${data.id}/preview`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) }).catch(() => null);
        if (stop) return;
        const j = r ? await r.json().catch(() => ({})) : {};
        if (r?.ok && j.url) return setPreviews((p) => ({ ...p, [want]: j.url }));
        if (r && r.status !== 202) break;
        await new Promise((res) => setTimeout(res, 1000));
      }
      if (!stop) setGaveUp(want);
    }, 500); // wait for typing to settle
    return () => { stop = true; clearTimeout(t); };
  }, [want, have, c, data.id]);

  const big = have ?? previews[`${c.style}@${firstLook}`];
  const updating = !have && gaveUp !== want;
  const styleThumb = (id: string) => previews[`${id}@${look(c)}`] ?? previews[`${id}@${firstLook}`];

  function toggleMuscle(id: string) {
    const on = c.muscles.includes(id);
    if (on && c.muscles.length === 1) return setError("Leave at least one muscle switched on.");
    set({ muscles: on ? c.muscles.filter((m) => m !== id) : data.muscles.map((m) => m.id).filter((m) => m === id || c.muscles.includes(m)) });
  }
  function movePause(i: number, dir: -1 | 1) {
    const cur = c.pauses[i];
    const free = valid.filter((f) => !c.pauses.includes(f));
    const next = dir < 0 ? free.filter((f) => f < cur).at(-1) : free.find((f) => f > cur);
    if (next === undefined) return;
    set({ pauses: c.pauses.map((p, k) => (k === i ? next : p)).sort((a, b) => a - b) });
  }
  const repNo = (f: number) => data.allReps.indexOf(f) + 1;
  const canAdd = c.pauses.length < MAX_PAUSES && valid.some((f) => !c.pauses.includes(f));

  async function make() {
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/reels/${data.id}/render`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) }).catch(() => null);
    if (r?.ok) return router.refresh();
    setBusy(false);
    setError(r ? (await r.json().catch(() => ({}))).message ?? "Couldn't start your Reel. Try again." : "No connection. Try again.");
  }

  return (
    <div className="space-y-7 pb-4">
      {data.warnings.map((w) => (
        <div key={w.code} className="overflow-hidden rounded-3xl bg-warn-bg">
          {w.photo && <img src={w.photo} alt="" className="h-32 w-full object-cover" />}
          <div className="p-4">
            <p className="text-sm font-bold text-warn">Tip{w.title ? ` · ${w.title}` : ""}</p>
            <p className="mt-1">{w.message}</p>
            <Link href={data.redo} className="mt-2 inline-block text-sm font-semibold underline">Film it again instead</Link>
          </div>
        </div>
      ))}

      <section aria-label="Preview">
        <div className="relative mx-auto aspect-[9/16] w-full max-w-[18rem] overflow-hidden rounded-3xl bg-surface">
          {big && <img src={big} alt={`Preview in the ${data.styles.find((s) => s.id === c.style)?.name} style`} className="h-full w-full object-cover" data-testid="preview" />}
          {updating && (
            <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white" aria-live="polite">Updating preview…</span>
          )}
        </div>
        <p className="mt-2 text-center text-sm text-muted">This is how a pause will look. Your video itself is never changed.</p>
      </section>

      <section>
        <h2 className="font-bold">Style</h2>
        <div className="-mx-5 mt-2 flex snap-x gap-3 overflow-x-auto px-5 pb-2" role="radiogroup" aria-label="Style">
          {data.styles.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={c.style === s.id} onClick={() => set({ style: s.id })}
              className={`w-28 flex-none snap-start rounded-2xl p-1.5 text-left ${c.style === s.id ? "bg-ink text-white" : "bg-surface"}`}>
              <img src={styleThumb(s.id)} alt="" className="aspect-[9/16] w-full rounded-xl object-cover" />
              <span className="mt-1 block px-1 text-sm font-bold leading-tight">{s.name}</span>
              {s.blurb && <span className={`block px-1 text-xs leading-tight ${c.style === s.id ? "text-white/70" : "text-muted"}`}>{s.blurb}</span>}
            </button>
          ))}
        </div>
      </section>

      <section>
        <label className="block">
          <span className="font-bold">Exercise name on the Reel</span>
          <input value={c.name} maxLength={40} onChange={(e) => set({ name: e.target.value })}
            className="mt-2 h-14 w-full rounded-2xl border border-line bg-surface px-4 outline-none focus:border-ink focus:bg-white" />
        </label>
      </section>

      <section>
        <h2 className="font-bold">Muscles to show</h2>
        <p className="text-sm text-muted">Tap to switch one off or on.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {data.muscles.map((m) => {
            const on = c.muscles.includes(m.id);
            return (
              <li key={m.id}>
                <button type="button" aria-pressed={on} onClick={() => toggleMuscle(m.id)}
                  className={`h-11 rounded-full px-4 font-semibold transition ${on ? (m.role === "primary" ? "bg-brand text-white" : "bg-ink text-white") : "border-2 border-line text-muted line-through"}`}>
                  {m.name}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {valid.length > 0 && (
        <section>
          <h2 className="font-bold">Pauses</h2>
          <p className="text-sm text-muted">The video freezes here to show each muscle. Move a pause to a better rep if you like.</p>
          <ol className="mt-3 space-y-3">
            {c.pauses.map((f, i) => (
              <li key={f} className="flex items-center gap-3 rounded-2xl bg-surface p-2">
                {thumbs.get(f) && <img src={thumbs.get(f)} alt="" className="h-20 w-[2.8rem] flex-none rounded-lg object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Pause {i + 1}</p>
                  <p className="text-sm text-muted">Rep {repNo(f)} of {data.repCount}</p>
                </div>
                <div className="flex flex-none gap-1.5">
                  <button type="button" onClick={() => movePause(i, -1)} disabled={!valid.some((v) => v < f && !c.pauses.includes(v))}
                    className="h-11 rounded-full border-2 border-ink px-3 text-sm font-semibold disabled:opacity-30">Earlier</button>
                  <button type="button" onClick={() => movePause(i, 1)} disabled={!valid.some((v) => v > f && !c.pauses.includes(v))}
                    className="h-11 rounded-full border-2 border-ink px-3 text-sm font-semibold disabled:opacity-30">Later</button>
                  {c.pauses.length > 1 && (
                    <button type="button" aria-label={`Remove pause ${i + 1}`} onClick={() => set({ pauses: c.pauses.filter((p) => p !== f) })}
                      className="h-11 w-11 rounded-full text-xl text-muted">×</button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {canAdd && (
            <button type="button" className="mt-3 h-11 font-semibold underline"
              onClick={() => set({ pauses: [...c.pauses, valid.find((f) => !c.pauses.includes(f) && f > (c.pauses.at(-1) ?? -1)) ?? valid.find((f) => !c.pauses.includes(f))!].sort((a, b) => a - b) })}>
              + Add a pause
            </button>
          )}
        </section>
      )}

      <section className="divide-y divide-line">
        {data.hasLogo
          ? <Switch on={c.logo} onChange={(logo) => set({ logo })} label="Show my logo" hint="Change it in Settings" />
          : <Link href="/app/settings" className="flex justify-between py-3"><span className="font-semibold">Add your logo</span><span className="text-muted">Settings →</span></Link>}
        <Switch on={c.sound} onChange={(sound) => set({ sound })} label="Keep the sound" hint="Your original audio, evened out" />
      </section>

      {error && <Notice tone="bad">{error}</Notice>}
      <div className="sticky bottom-0 -mx-5 space-y-2 bg-white/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Button onClick={make} disabled={busy || !c.name.trim()}>{busy ? "Starting…" : "Make my Reel"}</Button>
        <p className="text-center text-sm text-muted">{data.billing ? "Uses 1 Reel" : "Free while we're testing payments"}</p>
      </div>
    </div>
  );
}
