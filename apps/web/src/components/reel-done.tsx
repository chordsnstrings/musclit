"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { INSTALL_MOMENT } from "./install-overlay";
import { Button, LinkButton, Notice, Section, Tick } from "./ui";

/** Done: watch it, save or share it (share sheet: Save Video / Instagram), copy the caption, download. */
export function ReelDone({ id, name, video, poster, caption, hashtags, expiresAt }: {
  id: string; name: string; video: string; poster: string; caption: string; hashtags: string[]; expiresAt: string;
}) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = `${caption}\n\n${hashtags.join(" ")}`.trim();
  const until = new Date(expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  // Known only in the browser (the server can't tell), so read it after hydration without a mismatch.
  const canShareFiles = useSyncExternalStore(() => () => {}, () => "canShare" in navigator, () => false);

  // Fetch the file before the tap: share() must run straight from the tap, or iOS refuses it.
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    let stop = false;
    fetch(video).then((r) => r.blob()).then((b) => {
      if (!stop) setFile(new File([b], `musclit-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp4`, { type: "video/mp4" }));
    }).catch(() => {});
    const t = setTimeout(() => window.dispatchEvent(new Event(INSTALL_MOMENT)), 2500); // after the first Reel: offer install
    return () => { stop = true; clearTimeout(t); };
  }, [video, name]);

  async function post() {
    setError(null);
    await navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {}); // caption ready to paste
    if (!file || !navigator.canShare?.({ files: [file] })) {
      window.location.assign(new URL(`/api/reels/${id}/download`, window.location.href)); // a file, not a page
      return;
    }
    setSharing(true);
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Couldn't open sharing. Use Download instead.");
    } finally {
      setSharing(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Couldn't copy. Press and hold the caption to copy it.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-4 gap-4">
        <div className="col-span-4 mx-auto w-full max-w-[19rem] overflow-hidden rounded-[22px] border border-line bg-ink animate-pop">
          <video src={video} poster={poster} controls playsInline className="aspect-[9/16] w-full" data-testid="reel-video" />
        </div>
        <div className="col-span-4 flex items-center justify-center gap-2 text-sm text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Ready to post · <span className="font-mono text-[0.75rem] tracking-wider">1080 × 1920</span>
        </div>
      </div>
      <div className="space-y-2.5">
        <Button onClick={post} busy={sharing || (canShareFiles && !file)} disabled={sharing || (canShareFiles && !file)} arrow>
          {canShareFiles ? (file ? "Post to Instagram" : "Getting it ready") : "Download"}
        </Button>
        {canShareFiles && <p className="text-center text-sm text-muted">We copy your caption, then you pick Instagram (or Save Video).</p>}
        <Button variant="secondary" onClick={copy}>{copied ? <>Caption copied <Tick /></> : "Copy caption"}</Button>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <Section label="Caption" hint="Paste it under your Reel.">
        <p className="whitespace-pre-line rounded-[14px] border border-line bg-card p-4 leading-relaxed select-all" data-testid="caption">{text}</p>
      </Section>
      <div className="flex items-center justify-between border-t border-line pt-4 text-sm">
        <span className="text-muted">Available until <span className="font-medium text-ink">{until}</span></span>
        <a href={`/api/reels/${id}/download`} className="press font-medium underline underline-offset-4">Download</a>
      </div>
      <LinkButton href="/app/new" variant="secondary" arrow>Make another Reel</LinkButton>
    </div>
  );
}
