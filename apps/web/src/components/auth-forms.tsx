"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Notice } from "./ui";

const noop = () => () => {};

function useForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Submit stays off until React is running, so a tap on a slow phone can't do a plain form post and lose the input.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return { busy, setBusy, error, setError, info, setInfo, ready };
}

/** Plain-English versions of the auth errors trainers can actually hit. */
function friendly(code?: string, fallback = "Something went wrong. Please try again.") {
  const m: Record<string, string> = {
    USER_ALREADY_EXISTS: "There's already an account with this email. Log in instead.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There's already an account with this email. Log in instead.",
    INVALID_EMAIL_OR_PASSWORD: "That email and password don't match.",
    PASSWORD_TOO_SHORT: "Use at least 8 characters for your password.",
    INVALID_OTP: "That code isn't right. Check the email and try again.",
    OTP_EXPIRED: "That code has expired. We've sent you a new one.",
    TOO_MANY_ATTEMPTS: "Too many tries. Ask for a new code.",
    INVALID_EMAIL: "That doesn't look like an email address.",
  };
  return (code && m[code]) || fallback;
}

function PasswordField({ label, autoComplete, value, onChange }: { label: string; autoComplete: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Field label={label} type={show ? "text" : "password"} autoComplete={autoComplete} required minLength={8}
        value={value} onChange={(e) => onChange(e.target.value)} hint={autoComplete === "new-password" ? "At least 8 characters" : undefined} />
      <button type="button" onClick={() => setShow(!show)} className="press absolute top-[2.15rem] right-2 h-10 px-3 text-sm font-medium text-muted hover:text-ink">
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function SignUpForm() {
  const router = useRouter();
  const f = useForm();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setBusy(true); f.setError(null);
    const from = new URLSearchParams(location.search).get("from"); // which marketing button led here (D62)
    if (from) document.cookie = `ml_cta=${encodeURIComponent(from.slice(0, 60))}; Max-Age=3600; Path=/; SameSite=Lax`;
    const { error } = await authClient.signUp.email({ email, password, name: email.split("@")[0] });
    f.setBusy(false);
    if (error) return f.setError(friendly(error.code));
    router.push(`/verify?email=${encodeURIComponent(email)}`);
  }
  return (
    <form onSubmit={submit} className="stagger space-y-5">
      <Field label="Email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" autoComplete="new-password" value={password} onChange={setPassword} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button type="submit" disabled={!f.ready || f.busy}>{f.busy ? "Creating your account…" : "Create account"}</Button>
      <p className="pt-2 text-center text-sm text-muted">Already have an account? <Link className="font-medium text-ink underline underline-offset-4" href="/login">Log in</Link></p>
    </form>
  );
}

export function LogInForm() {
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "/app";
  const f = useForm();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setBusy(true); f.setError(null);
    const { data, error } = await authClient.signIn.email({ email, password });
    f.setBusy(false);
    if (error?.code === "EMAIL_NOT_VERIFIED") {
      await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
      return router.push(`/verify?email=${encodeURIComponent(email)}`);
    }
    if (error) return f.setError(friendly(error.code));
    const safe = next.startsWith("/app") || next.startsWith("/admin") ? next : "/app";
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      return router.push(`/login/2fa?next=${encodeURIComponent(safe)}`); // admins: authenticator code next
    }
    router.push(safe);
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="stagger space-y-5">
      <Field label="Email" type="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button type="submit" disabled={!f.ready || f.busy}>{f.busy ? "Logging in…" : "Log in"}</Button>
      <div className="flex justify-between pt-2 text-sm">
        <Link className="font-medium text-muted underline-offset-4 hover:text-ink hover:underline" href="/forgot">Forgot password?</Link>
        <Link className="font-medium underline underline-offset-4" href="/signup">Create account</Link>
      </div>
    </form>
  );
}

function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-2 block font-mono text-[0.7rem] font-medium tracking-[0.14em] text-muted uppercase">6-digit code</span>
      <input className="h-16 w-full rounded-[12px] border border-line bg-card text-center font-mono text-[1.9rem] font-medium tracking-[0.55em] outline-none transition-[border-color,box-shadow] duration-200 focus:border-ink focus:shadow-[0_0_0_4px_rgba(20,20,20,0.06)]"
        inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus
        value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-label="6-digit code" />
    </label>
  );
}

export function VerifyForm() {
  const router = useRouter();
  const email = useSearchParams().get("email") ?? "";
  const f = useForm();
  const [otp, setOtp] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setBusy(true); f.setError(null);
    const { error } = await authClient.emailOtp.verifyEmail({ email, otp });
    f.setBusy(false);
    if (error) {
      if (error.code === "OTP_EXPIRED") await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
      return f.setError(friendly(error.code));
    }
    router.push("/app");
    router.refresh();
  }
  async function resend() {
    f.setError(null);
    await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
    f.setInfo("We've sent a new code. It can take a minute to arrive.");
  }
  return (
    <form onSubmit={submit} className="stagger space-y-5">
      <p className="text-[1.02rem] leading-relaxed text-muted">We sent a code to <b>{email}</b>. Type it here.</p>
      <CodeField value={otp} onChange={setOtp} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      {f.info && <Notice>{f.info}</Notice>}
      <Button type="submit" disabled={!f.ready || f.busy || otp.length !== 6}>{f.busy ? "Checking…" : "Continue"}</Button>
      <Button type="button" variant="ghost" onClick={resend}>Send a new code</Button>
    </form>
  );
}

export function ForgotForm() {
  const router = useRouter();
  const f = useForm();
  const [email, setEmail] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setBusy(true);
    await authClient.emailOtp.requestPasswordReset({ email }); // same answer whether or not the account exists
    f.setBusy(false);
    router.push(`/reset?email=${encodeURIComponent(email)}`);
  }
  return (
    <form onSubmit={submit} className="stagger space-y-5">
      <p className="text-[1.02rem] leading-relaxed text-muted">Enter your email and we'll send you a code to reset your password.</p>
      <Field label="Email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" disabled={!f.ready || f.busy}>{f.busy ? "Sending…" : "Send code"}</Button>
    </form>
  );
}

export function ResetForm() {
  const router = useRouter();
  const email = useSearchParams().get("email") ?? "";
  const f = useForm();
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setBusy(true); f.setError(null);
    const { error } = await authClient.emailOtp.resetPassword({ email, otp, password });
    f.setBusy(false);
    if (error) return f.setError(friendly(error.code));
    router.push("/login?reset=1");
  }
  return (
    <form onSubmit={submit} className="stagger space-y-5">
      <p className="text-[1.02rem] leading-relaxed text-muted">If <b>{email}</b> has an account, we've sent it a code.</p>
      <CodeField value={otp} onChange={setOtp} />
      <PasswordField label="New password" autoComplete="new-password" value={password} onChange={setPassword} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button type="submit" disabled={!f.ready || f.busy || otp.length !== 6}>{f.busy ? "Saving…" : "Save new password"}</Button>
    </form>
  );
}
