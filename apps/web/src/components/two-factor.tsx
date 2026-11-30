"use client";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Label, Notice } from "./ui";

function CodeInput({ value, onChange, label = "6-digit code" }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <label className="block">
      <span className="mb-2 block font-mono text-[0.7rem] font-medium tracking-[0.14em] text-muted uppercase">{label}</span>
      <input className="h-16 w-full rounded-[12px] border border-line bg-card text-center font-mono text-[1.9rem] font-medium tracking-[0.55em] outline-none focus:border-ink"
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus aria-label={label}
        value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
    </label>
  );
}

/** Admins: switch on an authenticator app (TOTP). Required before /admin opens. */
export function TotpSetup() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [setup, setSetup] = useState<{ qr: string; secret: string; backup: string[] } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { data, error } = await authClient.twoFactor.enable({ password });
    setBusy(false);
    if (error || !data || !("totpURI" in data)) return setError(error?.message ?? "That password isn't right.");
    const secret = new URL(data.totpURI).searchParams.get("secret") ?? "";
    setSetup({ qr: await QRCode.toString(data.totpURI, { type: "svg", margin: 0, color: { dark: "#141414", light: "#00000000" } }), secret, backup: data.backupCodes });
  }
  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    setBusy(false);
    if (error) return setError("That code didn't match. Check the time on your phone and try the newest code.");
    router.push("/admin");
    router.refresh();
  }

  if (!setup) {
    return (
      <form onSubmit={start} className="space-y-5">
        <p className="text-muted">The admin area shows customers and money, so it needs a second step: a code from an authenticator app (1Password, Google Authenticator, Authy).</p>
        <Field label="Your password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" busy={busy} disabled={busy} arrow>Set up the authenticator</Button>
      </form>
    );
  }
  return (
    <form onSubmit={confirm} className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        <div className="col-span-2 rounded-[14px] border border-line bg-card p-3 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: setup.qr }} />
        <div className="col-span-2 space-y-2 text-sm">
          <Label>1 · Scan</Label><p>Scan the code with your authenticator app.</p>
          <Label className="pt-2">Or type</Label><p className="font-mono text-xs break-all" data-testid="totp-secret">{setup.secret}</p>
        </div>
      </div>
      <div>
        <Label>Backup codes (keep them safe, each works once)</Label>
        <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm">{setup.backup.map((b) => <li key={b}>{b}</li>)}</ul>
      </div>
      <CodeInput value={code} onChange={setCode} label="2 · Enter the code it shows" />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" busy={busy} disabled={busy || code.length !== 6} arrow>Confirm and open the admin</Button>
    </form>
  );
}

/** Second step at login for accounts with an authenticator. */
export function TwoFactorForm() {
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "/admin";
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = backup ? await authClient.twoFactor.verifyBackupCode({ code }) : await authClient.twoFactor.verifyTotp({ code });
    setBusy(false);
    if (error) return setError(backup ? "That backup code isn't valid." : "That code didn't match. Try the newest one.");
    router.push(next.startsWith("/admin") || next.startsWith("/app") ? next : "/admin");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-muted">{backup ? "Type one of your backup codes." : "Open your authenticator app and type the 6-digit code for Musclit."}</p>
      {backup ? <Field label="Backup code" required value={code} onChange={(e) => setCode(e.target.value.trim())} autoFocus />
        : <CodeInput value={code} onChange={setCode} />}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" busy={busy} disabled={busy || (!backup && code.length !== 6)} arrow>Continue</Button>
      <Button type="button" variant="ghost" onClick={() => { setBackup(!backup); setCode(""); setError(null); }}>{backup ? "Use the authenticator instead" : "Use a backup code"}</Button>
    </form>
  );
}
