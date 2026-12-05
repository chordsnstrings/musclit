"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { JobStatus } from "@musclit/db/schema";
import { CHECK_STAGES, MAKE_STAGES, STAGE_TEXT, STATUS_TEXT, WORKING } from "@/lib/reels";
import { Button, Label, LinkButton, Notice, Progress, StatusDot, Tick } from "./ui";

type Check = { level: "fail" | "warn" | "info"; code: string; message: string; rule: string | null };
type Review = { verdict: "pass" | "warn" | "fail"; checks: Check[] };
type State = { status: JobStatus; stage: string | null; progress: number; review: unknown; errorCode: string | null };
type RuleInfo = Record<string, { title: string; photo: string | null; step: string }>;

/** Checking / making / failed / needs a new video. Polls while working; refreshes the page when the state changes. */
export function ReelStatus({ id, initial, ruleInfo, redo, canRetry, spin = false }: {
  id: string; initial: State; ruleInfo: RuleInfo; redo: string; canRetry: boolean; spin?: boolean;
}) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!WORKING.has(s.status)) return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/reels/${id}`, { cache: "no-store" }).catch(() => null);
      if (!r?.ok || stop) return;
      const next: State = await r.json();
      setS(next);
      if (!WORKING.has(next.status)) router.refresh(); // the server page renders Check and choose / Done
    };
    const t = setInterval(tick, 2000);
    const onVisible = () => document.visibilityState === "visible" && tick(); // back from another app: refresh now
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [id, s.status, router]);

  const text = STATUS_TEXT[s.status];
  if (WORKING.has(s.status)) {
    const making = s.status === "queued" || s.status === "rendering";
    const stages = making ? MAKE_STAGES : CHECK_STAGES;
    const at = Math.max(0, stages.indexOf(s.stage ?? stages[0]));
    return (
      <div aria-live="polite">
        <div className="flex items-baseline justify-between">
          <p className="text-[1.35rem] font-semibold tracking-[-0.02em]">{text.label}</p>
          <span className="font-mono text-sm text-muted tabular">{Math.max(1, s.progress)}%</span>
        </div>
        <div className="mt-4"><Progress value={s.progress} label={text.label} /></div>
        <ol className="mt-8 border-t border-line">
          {stages.map((st, i) => {
            const state = s.status === "queued" ? "next" : i < at ? "done" : i === at ? "now" : "next";
            return (
              <li key={st} className={`grid grid-cols-4 items-center gap-4 border-b border-line py-3.5 transition-colors duration-500 ${state === "next" ? "text-muted" : ""}`}>
                <span className="col-span-1 font-mono text-[0.7rem] tracking-[0.14em] text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="col-span-3 flex items-center justify-between gap-3">
                  <span className={state === "now" ? "font-medium" : ""}>{STAGE_TEXT[st]}</span>
                  {state === "done" ? <Tick className="text-ok" /> : state === "now" ? <StatusDot tone="work" /> : null}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-6 text-sm leading-relaxed text-muted">
          {s.status === "queued" ? "In the queue. " : ""}
          {making ? `This takes about ${spin ? "3 minutes with the 3D spin" : "2 minutes"}. You can leave: we'll email you when it's ready.`
            : "This usually takes under a minute. You can leave this screen; we'll keep going."}
        </p>
      </div>
    );
  }

  const review = s.review as Review | null;
  async function retry() {
    setBusy(true);
    const r = await fetch(`/api/reels/${id}/render`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    setBusy(false);
    if (r?.ok) setS({ ...s, status: "queued", progress: 0, stage: null });
  }
  return (
    <div className="space-y-5">
      <p className={`flex items-center gap-2.5 text-[1.35rem] font-semibold tracking-[-0.02em] ${text.tone === "bad" ? "text-brand-ink" : ""}`}><StatusDot tone={text.tone} />{text.label}</p>
      {s.status === "failed" && (
        <Notice tone="bad">
          {s.errorCode === "render_failed" ? "We couldn't finish making this Reel. You haven't been charged." : "We couldn't check this video. You haven't been charged. Try uploading it again."}
        </Notice>
      )}
      {review?.checks.filter((c) => c.level === "fail").map((c) => {
        const info = c.rule ? ruleInfo[c.rule] : undefined;
        return (
          <div key={c.code} className="overflow-hidden rounded-[16px] border border-brand/25 bg-bad-bg animate-rise">
            {info?.photo && <img src={info.photo} alt="" className="h-40 w-full object-cover img-in" />}
            <div className="p-4">
              <Label className="text-brand-ink">Needs a new video{info ? ` · ${info.title}` : ""}</Label>
              <p className="mt-1.5 text-[1.02rem] leading-snug">{c.message}</p>
            </div>
          </div>
        );
      })}
      {s.status === "rejected" && (
        <div className="space-y-3">
          <Notice>You haven't been charged. Film it again with the steps below and upload the new video.</Notice>
          <LinkButton href={redo} arrow>See how to film it</LinkButton>
        </div>
      )}
      {s.status === "failed" && (canRetry
        ? <Button onClick={retry} busy={busy} disabled={busy}>{busy ? "Starting" : "Try again"}</Button>
        : <LinkButton href="/app/new" arrow>Upload again</LinkButton>)}
    </div>
  );
}
