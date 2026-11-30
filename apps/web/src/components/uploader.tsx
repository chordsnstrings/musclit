"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Notice } from "./ui";

const MAX_BYTES = 200 * 1024 * 1024;
const MAX_SECONDS = 60.5;

function videoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(Number.isFinite(v.duration) ? v.duration : null); };
    v.onerror = () => resolve(null);
    v.src = URL.createObjectURL(file);
  });
}

function putPart(url: string, blob: Blob, onProgress: (loaded: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      const etag = xhr.getResponseHeader("ETag");
      if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
      else reject(new Error(`part failed: ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(blob);
  });
}

/** Choose a video (photo library or files; uploads only, the app never records), check it, upload it in parts. */
export function Uploader({ exerciseId, label = "Upload video", variant = "primary", markGuideSeen = false }: {
  exerciseId: string | null; label?: string; variant?: "primary" | "secondary"; markGuideSeen?: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function onFile(file: File) {
    setError(null);
    if (!/^video\/(mp4|quicktime)$/.test(file.type) && !/\.(mp4|mov)$/i.test(file.name)) {
      return setError("Choose an MP4 or MOV video.");
    }
    if (file.size > MAX_BYTES) return setError("This video is too big (over 200 MB). Film in 1080p at 30 fps, or trim it.");
    const seconds = await videoDuration(file);
    if (seconds !== null && seconds > MAX_SECONDS) return setError("Keep the video under 60 seconds. Trim it to your best 2 to 5 reps.");
    if (seconds !== null && seconds < 3) return setError("This video is too short. Film 2 to 5 full reps.");

    let lock: { release: () => Promise<void> } | null = null;
    try {
      lock = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
    } catch { /* not supported: fine */ }
    try {
      setProgress(0);
      const start = await fetch("/api/uploads", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ exerciseId, name: file.name, size: file.size, type: file.type || "video/mp4", seconds }),
      });
      const s = await start.json().catch(() => ({}));
      if (!start.ok) throw new Error(s.message ?? "Couldn't start the upload.");
      const { jobId, partSize, urls } = s as { jobId: string; partSize: number; urls: string[] };
      const loaded = new Array(urls.length).fill(0);
      const parts: { partNumber: number; etag: string }[] = [];
      for (let i = 0; i < urls.length; i++) {
        const blob = file.slice(i * partSize, Math.min(file.size, (i + 1) * partSize));
        for (let attempt = 1; ; attempt++) {
          try {
            const etag = await putPart(urls[i], blob, (l) => { loaded[i] = l; setProgress(loaded.reduce((a, b) => a + b, 0) / file.size); });
            parts.push({ partNumber: i + 1, etag });
            break;
          } catch (e) {
            if (attempt >= 4) throw e;
            await new Promise((r) => setTimeout(r, 1500 * attempt)); // patchy gym wifi: retry the part
          }
        }
      }
      const done = await fetch("/api/uploads/complete", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId, parts }),
      });
      if (!done.ok) throw new Error((await done.json().catch(() => ({}))).message ?? "Couldn't finish the upload. Try again in a minute.");
      router.push(`/app/reels/${jobId}`);
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error && e.message !== "network" ? e.message : "The upload stopped. Check your connection and try again.");
    } finally {
      await lock?.release().catch(() => {});
    }
  }

  return (
    <div className="space-y-3">
      <input ref={input} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" className="hidden" data-testid="file"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void onFile(f); }} />
      {progress !== null ? (
        <div aria-live="polite">
          <div className="h-3 w-full overflow-hidden rounded-full bg-surface"><div className="h-full bg-ink transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <p className="mt-2 text-sm text-muted">Uploading… {Math.round(progress * 100)}%. Keep Musclit open.</p>
        </div>
      ) : (
        <Button variant={variant} onClick={() => {
          if (markGuideSeen) void fetch("/api/guide", { method: "POST" }).catch(() => {}); // don't ask again before uploads
          input.current?.click();
        }}>{label}</Button>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  );
}
