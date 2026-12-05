"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Choices } from "@musclit/db/schema";
import { Button, Dots, Label, LinkButton, Notice, Section, Switch, Tick } from "./ui";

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
  spinFrames: number[]; // rep frames the 3D turn-around can follow (D79)
  billing: boolean;
  reelsLeft: number;
  warnings: { code: string; message: string; title: string | null; photo: string | null }[];
  redo: string;
};

const MAX_PAUSES = 3;
const look = (c: Choices) => [c.name.trim(), c.muscles.join(","), c.pauses[0] ?? "", c.logo].join("|"); // what a preview shows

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
  const [needsReels, setNeedsReels] = useState(false);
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
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.status === 402 || j.needsReels) return setNeedsReels(true); // your choices are saved: buy, then come back here
    setError(r ? j.message ?? "Couldn't start your Reel. Try again." : "No connection. Try again.");
  }

  const styleName = data.styles.find((s) => s.id === c.style)?.name;
  let n = 0;
  return (
    <div className="space-y-10">
      {data.warnings.map((w) => (
        <div key={w.code} className="overflow-hidden rounded-[16px] border border-warn/30 bg-warn-bg animate-rise">
          {w.photo && <img src={w.photo} alt="" className="h-32 w-full object-cover img-in" />}
          <div className="p-4">
            <Label className="text-warn">Tip{w.title ? ` · ${w.title}` : ""}</Label>
            <p className="mt-1.5 leading-snug">{w.message}</p>
            <Link href={data.redo} className="press mt-2 inline-block text-sm font-medium underline underline-offset-4">Film it again instead</Link>
          </div>
        </div>
      ))}

      <section aria-label="Preview" className="grid grid-cols-4 gap-4">
        <div className="relative col-span-4 mx-auto aspect-[9/16] w-full max-w-[17rem] overflow-hidden rounded-[22px] border border-line bg-surface">
          {big && <img key={big} src={big} alt={`Preview in the ${styleName} style`} className="h-full w-full object-cover img-in" data-testid="preview" />}
          <span className={`absolute inset-x-0 bottom-3 mx-auto flex w-fit items-center gap-2 rounded-full bg-ink/85 px-3 py-1.5 text-sm font-medium text-paper backdrop-blur transition-all duration-300 ${updating ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}
            aria-live="polite" aria-hidden={!updating}>
            {updating && <>Updating preview… <Dots /></>}
          </span>
        </div>
        <p className="col-span-4 text-center text-sm text-muted">How a pause will look in <b className="font-medium text-ink">{styleName}</b>. Your footage itself is never changed.</p>
      </section>

      <Section n={++n} label="Style" hint={`Swipe for all ${data.styles.length}. Same price.`}>
        <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2" role="radiogroup" aria-label="Style">
          {data.styles.map((s) => {
            const on = c.style === s.id;
            return (
              <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => set({ style: s.id })}
                className={`press relative w-[7.25rem] flex-none snap-start rounded-[14px] border p-1.5 text-left transition-colors ${on ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-line-2"}`}>
                <img src={styleThumb(s.id)} alt="" className="aspect-[9/16] w-full rounded-[10px] object-cover img-in" />
                {on && <span className="absolute top-3 right-3 flex h-6 w-6 items-center justify-center rounded-full bg-paper text-ink"><Tick className="h-3.5 w-3.5" /></span>}
                <span className="mt-2 block px-1 text-sm font-medium leading-tight">{s.name}</span>
                {s.blurb && <span className={`mt-0.5 mb-1 block px-1 text-[0.72rem] leading-tight ${on ? "text-paper/65" : "text-muted"}`}>{s.blurb}</span>}
              </button>
            );
          })}
        </div>
      </Section>

      <Section n={++n} label="Exercise name" hint="Shown on the cards.">
        <input value={c.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} aria-label="Exercise name on the Reel"
          className="h-14 w-full rounded-[12px] border border-line bg-card px-4 outline-none transition-[border-color,box-shadow] duration-200 hover:border-line-2 focus:border-ink focus:shadow-[0_0_0_4px_rgba(20,20,20,0.06)]" />
      </Section>

      <Section n={++n} label="Muscles to show" hint="Tap to switch one off or on.">
        <ul className="flex flex-wrap gap-2">
          {data.muscles.map((m) => {
            const on = c.muscles.includes(m.id);
            return (
              <li key={m.id}>
                <button type="button" aria-pressed={on} onClick={() => toggleMuscle(m.id)}
                  className={`press inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[0.95rem] font-medium ${on ? (m.role === "primary" ? "border-brand bg-brand text-white" : "border-ink bg-ink text-paper") : "border-line-2 bg-transparent text-muted line-through decoration-1"}`}>
                  {on && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80 animate-pop" aria-hidden />}{m.name}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 flex items-center gap-2 text-xs text-muted"><span className="h-2 w-2 rounded-full bg-brand" />Main muscle <span className="ml-2 h-2 w-2 rounded-full bg-ink" />Also working</p>
      </Section>

      {valid.length > 0 && (
        <Section n={++n} label="Pauses" hint="The video freezes here to show each muscle. Move a pause to a better rep.">
          <ol className="divide-y divide-line border-y border-line">
            {c.pauses.map((f, i) => (
              <li key={i} className="flex items-center gap-3 py-3">
                {thumbs.get(f) && <img key={f} src={thumbs.get(f)} alt="" className="h-[4.5rem] w-10 flex-none rounded-[8px] object-cover img-in" />}
                <div className="min-w-0 flex-1">
                  <Label>Pause {String(i + 1).padStart(2, "0")}</Label>
                  <p key={f} className="mt-1 font-medium animate-fade">Rep {repNo(f)} <span className="text-muted">of {data.repCount}</span></p>
                </div>
                <div className="flex flex-none items-center gap-1.5">
                  <button type="button" onClick={() => movePause(i, -1)} disabled={!valid.some((v) => v < f && !c.pauses.includes(v))}
                    className="press h-11 rounded-full border border-ink/80 px-3.5 text-sm font-medium disabled:border-line disabled:text-muted/60">Earlier</button>
                  <button type="button" onClick={() => movePause(i, 1)} disabled={!valid.some((v) => v > f && !c.pauses.includes(v))}
                    className="press h-11 rounded-full border border-ink/80 px-3.5 text-sm font-medium disabled:border-line disabled:text-muted/60">Later</button>
                  {c.pauses.length > 1 && (
                    <button type="button" aria-label={`Remove pause ${i + 1}`} onClick={() => set({ pauses: c.pauses.filter((p) => p !== f) })}
                      className="press flex h-11 w-9 items-center justify-center text-muted hover:text-ink">
                      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="m5.5 5.5 9 9m0-9-9 9" strokeLinecap="round" /></svg>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {canAdd && (
            <button type="button" className="press mt-3 inline-flex h-11 items-center gap-2 text-sm font-medium text-muted hover:text-ink"
              onClick={() => set({ pauses: [...c.pauses, valid.find((f) => !c.pauses.includes(f) && f > (c.pauses.at(-1) ?? -1)) ?? valid.find((f) => !c.pauses.includes(f))!].sort((a, b) => a - b) })}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line-2 text-base leading-none">+</span>Add a pause
            </button>
          )}
        </Section>
      )}

      <Section n={++n} label="Finishing touches">
        <div className="divide-y divide-line border-y border-line">
          {data.hasLogo
            ? <Switch on={c.logo} onChange={(logo) => set({ logo })} label="Show my logo" hint="Change it in Settings" />
            : <Link href="/app/settings" className="press flex items-center justify-between py-3.5"><span className="font-medium">Add your logo</span><span className="text-sm text-muted">Settings →</span></Link>}
          <Switch on={c.sound} onChange={(sound) => set({ sound })} label="Keep the sound" hint="Your original audio, evened out" />
          {data.spinFrames.length > 0 && (
            <Switch on={!!c.spin} onChange={(spin) => set({ spin })} label="3D spin"
              hint={c.spin && !c.pauses.some((f) => data.spinFrames.includes(f)) ? "Pick a pause where your whole body is in shot" : "Freezes a rep and circles it in 3D. Takes about a minute longer"} />
          )}
        </div>
      </Section>

      {error && <Notice tone="bad">{error}</Notice>}
      {needsReels && (
        <div ref={(el) => el?.scrollIntoView({ behavior: "smooth", block: "center" })} className="rounded-[16px] border border-ink bg-card p-4 animate-rise">
          <p className="font-semibold">You're out of Reels</p>
          <p className="mt-1 text-sm text-muted">Your choices are saved. Buy Reels and you'll come straight back here to make it.</p>
          <LinkButton href={`/app/buy?then=${encodeURIComponent(`/app/reels/${data.id}`)}`} className="mt-3" arrow>Buy Reels</LinkButton>
        </div>
      )}
      <div className="safe-bottom sticky bottom-0 -mx-5 space-y-2 border-t border-line bg-paper/90 px-5 pt-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          {big && (
            <button type="button" aria-label="See the preview" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className={`press relative h-14 w-8 flex-none overflow-hidden rounded-[6px] border ${updating ? "border-ink" : "border-line"}`}>
              <img key={big} src={big} alt="" className="h-full w-full object-cover img-in" />
              {updating && <span className="absolute inset-0 bg-paper/50 animate-breathe" />}
            </button>
          )}
          <Button onClick={make} busy={busy} disabled={busy || !c.name.trim()} arrow>{busy ? "Starting" : "Make my Reel"}</Button>
        </div>
        <p className="text-center font-mono text-[0.7rem] tracking-[0.12em] text-muted uppercase">{!data.billing ? "Free while we're testing payments" : data.reelsLeft > 0 ? `Uses 1 Reel · ${data.reelsLeft} left` : "No Reels left: buy some to make it"}</p>
      </div>
    </div>
  );
}
