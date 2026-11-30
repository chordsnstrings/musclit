"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Notice } from "./ui";

const CORNERS = [["top_left", "Top left"], ["top_right", "Top right"], ["bottom_left", "Bottom left"], ["bottom_right", "Bottom right"]] as const;

export function LogoSettings({ logo, corner }: { logo: string | null; corner: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(corner);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    const r = await fetch("/api/logo", { method: "POST", body: form }).catch(() => null);
    setBusy(false);
    if (r?.ok) router.refresh();
    else setError(r ? (await r.json().catch(() => ({}))).message ?? "Couldn't upload the logo." : "No connection. Try again.");
  }
  async function pick(c: string) {
    setAt(c);
    await fetch("/api/logo", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ corner: c }) }).catch(() => null);
  }
  async function remove() {
    await fetch("/api/logo", { method: "DELETE" }).catch(() => null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <input ref={input} type="file" accept="image/png,image/svg+xml,.png,.svg" className="hidden" data-testid="logo-file"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      {logo && (
        <>
          <div className="flex h-32 items-center justify-center rounded-3xl bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:20px_20px]">
            <img src={logo} alt="Your logo" className="max-h-24 max-w-[70%] object-contain" />
          </div>
          <div>
            <p className="font-semibold">Corner</p>
            <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Logo corner">
              {CORNERS.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={at === id} onClick={() => pick(id)}
                  className={`h-12 rounded-2xl font-semibold ${at === id ? "bg-ink text-white" : "bg-surface"}`}>{label}</button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">If the logo would cover the muscles or a card, it steps aside for that moment.</p>
          </div>
        </>
      )}
      <Button variant={logo ? "secondary" : "primary"} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Uploading…" : logo ? "Change logo" : "Upload logo (PNG or SVG)"}
      </Button>
      {logo && <Button variant="ghost" onClick={remove}>Remove logo</Button>}
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  );
}
