"use client";
import { useState } from "react";
import { Button, Notice } from "./ui";

/** Opens the Stripe Customer Portal: card, invoices, cancel the plan. */
export function ManagePlan() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function open() {
    setBusy(true); setError(null);
    const r = await fetch("/api/billing/portal", { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) return window.location.assign(j.url);
    setBusy(false);
    setError(j.message ?? "Couldn't open your plan. Try again.");
  }
  return (
    <>
      <Button variant="secondary" onClick={open} busy={busy} disabled={busy}>Manage plan</Button>
      {error && <Notice tone="bad">{error}</Notice>}
    </>
  );
}
