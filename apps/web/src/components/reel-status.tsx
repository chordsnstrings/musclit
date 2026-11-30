"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { JobStatus } from "@musclit/db/schema";
import { STATUS_TEXT, WORKING } from "@/lib/reels";
import { Button, Notice } from "./ui";

type Check = { level: "fail" | "warn" | "info"; code: string; message: string; rule: string | null };
type Review = { verdict: "pass" | "warn" | "fail"; charge_allowed: boolean; checks: Check[] };
type Plan = { display_name?: string; muscles?: { id: string; role: string; cue: string }[]; source?: string };
type State = { status: JobStatus; stage: string | null; progress: number; review: unknown; plan: unknown; errorCode: string | null };
type RuleInfo = Record<string, { title: string; photo: string | null; step: string }>;

export function ReelStatus({ id, exerciseId, initial, ruleInfo }: { id: string; exerciseId: string | null; initial: State; ruleInfo: RuleInfo }) {
  const [s, setS] = useState(initial);
  useEffect(() => {
    if (!WORKING.has(s.status)) return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/reels/${id}`, { cache: "no-store" }).catch(() => null);
      if (r?.ok && !stop) setS(await r.json());
    };
    const t = setInterval(tick, 2000);
    const onVisible = () => document.visibilityState === "visible" && tick(); // back from another app: refresh now
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [id, s.status]);

  const text = STATUS_TEXT[s.status];
  if (WORKING.has(s.status)) {
    return (
      <div aria-live="polite" className="space-y-4">
        <p className="text-xl font-bold">{text.label}</p>
        <div className="h-3 w-full overflow-hidden rounded-full bg-surface">
          <div className="h-full bg-ink transition-all duration-700" style={{ width: `${Math.max(5, s.progress)}%` }} />
        </div>
        <p className="text-muted">{s.stage ?? "Getting started"}. This usually takes under a minute. You can leave this screen; we'll keep going.</p>
      </div>
    );
  }
  const review = s.review as Review | null;
  const plan = s.plan as Plan | null;
  const redo = exerciseId ? `/app/new/${exerciseId}/how` : "/app/new/other";
  return (
    <div className="space-y-5">
      <p className={`text-xl font-bold ${text.tone === "bad" ? "text-brand-ink" : ""}`}>{text.label}</p>
      {s.status === "failed" && <Notice tone="bad">We couldn't check this video. You haven't been charged. Try uploading it again.</Notice>}
      {review && review.checks.filter((c) => c.level !== "info").map((c) => {
        const info = c.rule ? ruleInfo[c.rule] : undefined;
        return (
          <div key={c.code} className={`overflow-hidden rounded-3xl ${c.level === "fail" ? "bg-bad-bg" : "bg-warn-bg"}`}>
            {info?.photo && <img src={info.photo} alt="" className="h-40 w-full object-cover" />}
            <div className="p-4">
              <p className={`text-sm font-bold ${c.level === "fail" ? "text-brand-ink" : "text-warn"}`}>{c.level === "fail" ? "Needs a new video" : "Tip"}{info ? ` · ${info.title}` : ""}</p>
              <p className="mt-1 text-[1.02rem]">{c.message}</p>
            </div>
          </div>
        );
      })}
      {review?.checks.filter((c) => c.level === "info").map((c) => <p key={c.code} className="text-sm text-muted">{c.message}</p>)}
      {plan?.muscles && s.status !== "rejected" && (
        <div className="rounded-3xl bg-surface p-5">
          <p className="text-sm font-semibold text-muted">We found</p>
          <p className="mt-1 text-lg font-bold">{plan.display_name}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {plan.muscles.map((m) => (
              <li key={m.id} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${m.role === "primary" ? "bg-brand text-white" : "bg-white"}`}>{m.id.replace("_", " ")}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">Checking and changing the muscles, pauses and style comes next.</p>
        </div>
      )}
      {s.status === "rejected" ? (
        <div className="space-y-3">
          <Notice>You haven't been charged. Film it again with the steps below and upload the new video.</Notice>
          <Link href={redo} className="flex h-14 items-center justify-center rounded-full bg-ink font-semibold text-white">See how to film it</Link>
        </div>
      ) : (
        (s.status === "review" || s.status === "qc_warning") && (
          <div className="space-y-3">
            {s.status === "qc_warning" && <Link href={redo} className="flex h-14 items-center justify-center rounded-full border-2 border-ink font-semibold">Film it again</Link>}
            <Button disabled>Make my Reel (payments arrive next)</Button>
          </div>
        )
      )}
    </div>
  );
}
