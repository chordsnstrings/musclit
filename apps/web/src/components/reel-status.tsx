"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { JobStatus } from "@musclit/db/schema";
import { STAGE_TEXT, STATUS_TEXT, WORKING } from "@/lib/reels";
import { Button, Notice } from "./ui";

type Check = { level: "fail" | "warn" | "info"; code: string; message: string; rule: string | null };
type Review = { verdict: "pass" | "warn" | "fail"; checks: Check[] };
type State = { status: JobStatus; stage: string | null; progress: number; review: unknown; errorCode: string | null };
type RuleInfo = Record<string, { title: string; photo: string | null; step: string }>;

/** Checking / making / failed / needs a new video. Polls while working; refreshes the page when the state changes. */
export function ReelStatus({ id, initial, ruleInfo, redo, canRetry }: {
  id: string; initial: State; ruleInfo: RuleInfo; redo: string; canRetry: boolean;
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
    return (
      <div aria-live="polite" className="space-y-4">
        <p className="text-xl font-bold">{text.label}</p>
        <div className="h-3 w-full overflow-hidden rounded-full bg-surface">
          <div className="h-full bg-ink transition-all duration-700" style={{ width: `${Math.max(5, s.progress)}%` }} />
        </div>
        <p className="text-muted">
          {(s.stage && STAGE_TEXT[s.stage]) ?? (s.status === "queued" ? "In the queue" : "Getting started")}.{" "}
          {making ? "This takes about 2 minutes. You can leave: we'll email you when it's ready."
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
      <p className={`text-xl font-bold ${text.tone === "bad" ? "text-brand-ink" : ""}`}>{text.label}</p>
      {s.status === "failed" && (
        <Notice tone="bad">
          {s.errorCode === "render_failed" ? "We couldn't finish making this Reel. You haven't been charged." : "We couldn't check this video. You haven't been charged. Try uploading it again."}
        </Notice>
      )}
      {review?.checks.filter((c) => c.level === "fail").map((c) => {
        const info = c.rule ? ruleInfo[c.rule] : undefined;
        return (
          <div key={c.code} className="overflow-hidden rounded-3xl bg-bad-bg">
            {info?.photo && <img src={info.photo} alt="" className="h-40 w-full object-cover" />}
            <div className="p-4">
              <p className="text-sm font-bold text-brand-ink">Needs a new video{info ? ` · ${info.title}` : ""}</p>
              <p className="mt-1 text-[1.02rem]">{c.message}</p>
            </div>
          </div>
        );
      })}
      {s.status === "rejected" && (
        <div className="space-y-3">
          <Notice>You haven't been charged. Film it again with the steps below and upload the new video.</Notice>
          <Link href={redo} className="flex h-14 items-center justify-center rounded-full bg-ink font-semibold text-white">See how to film it</Link>
        </div>
      )}
      {s.status === "failed" && (canRetry
        ? <Button onClick={retry} disabled={busy}>{busy ? "Starting…" : "Try again"}</Button>
        : <Link href="/app/new" className="flex h-14 items-center justify-center rounded-full bg-ink font-semibold text-white">Upload again</Link>)}
    </div>
  );
}
