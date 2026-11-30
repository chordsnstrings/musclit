import { MICROS } from "./core";

/** $1,234.56; amounts under a dollar keep 4 decimals so per-video costs stay visible. */
export function usd(micros: number | null | undefined, opts: { precise?: boolean; sign?: boolean } = {}) {
  if (micros === null || micros === undefined || Number.isNaN(micros)) return "–";
  const v = micros / MICROS;
  const small = opts.precise ?? (Math.abs(v) < 1 && v !== 0);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: small ? 4 : 2, maximumFractionDigits: small ? 4 : 2 });
  return `${v < 0 ? "−" : opts.sign && v > 0 ? "+" : ""}$${s}`;
}
export const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "–" : `${(v * 100).toFixed(d)}%`);
export const int = (v: number | null | undefined) => (v === null || v === undefined ? "–" : Math.round(v).toLocaleString("en-US"));
export const secs = (v: number | null | undefined) => (v === null || v === undefined ? "–" : v < 90 ? `${v.toFixed(0)} s` : `${(v / 60).toFixed(1)} min`);
export const day = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–";
export const dateTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : "–";
