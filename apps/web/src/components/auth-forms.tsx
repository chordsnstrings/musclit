"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Notice } from "./ui";

function useForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  return { busy, setBusy, error, setError, info, setInfo };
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
      <button type="button" onClick={() => setShow(!show)} className="absolute top-8 right-3 h-10 px-2 text-sm font-semibold text-muted">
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
    const { error } = await authClient.signUp.email({ email, password, name: email.split("@")[0] });
    f.setBusy(false);
    if (error) return f.setError(friendly(error.code));
    router.push(`/verify?email=${encodeURIComponent(email)}`);
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" autoComplete="new-password" value={password} onChange={setPassword} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button type="submit" disabled={f.busy}>{f.busy ? "Creating your account…" : "Create account"}</Button>
      <p className="text-center text-[0.95rem] text-muted">Already have an account? <Link className="font-semibold text-ink underline" href="/login">Log in</Link></p>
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
    const { error } = await authClient.signIn.email({ email, password });
    f.setBusy(false);
    if (error?.code === "EMAIL_NOT_VERIFIED") {
      await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
      return router.push(`/verify?email=${encodeURIComponent(email)}`);
    }
    if (error) return f.setError(friendly(error.code));
    router.push(next.startsWith("/app") ? next : "/app");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Email" type="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button type="submit" disabled={f.busy}>{f.busy ? "Logging in…" : "Log in"}</Button>
      <div className="flex justify-between text-[0.95rem]">
        <Link className="font-semibold underline" href="/forgot">Forgot password?</Link>
        <Link className="font-semibold underline" href="/signup">Create account</Link>
      </div>
    </form>
  );
}

function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">6-digit code</span>
      <input className="h-16 w-full rounded-2xl border border-line bg-surface text-center text-3xl font-bold tracking-[0.5em] outline-none focus:border-ink focus:bg-white"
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
    <form onSubmit={submit} className="space-y-4">
      <p className="text-[1.05rem]">We sent a code to <b>{email}</b>. Type it here.</p>
      <CodeField value={otp} onChange={setOtp} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      {f.info && <Notice>{f.info}</Notice>}
      <Button type="submit" disabled={f.busy || otp.length !== 6}>{f.busy ? "Checking…" : "Continue"}</Button>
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
    <form onSubmit={submit} className="space-y-4">
      <p className="text-[1.05rem]">Enter your email and we'll send you a code to reset your password.</p>
      <Field label="Email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" disabled={f.busy}>{f.busy ? "Sending…" : "Send code"}</Button>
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
    <form onSubmit={submit} className="space-y-4">
      <p className="text-[1.05rem]">If <b>{email}</b> has an account, we've sent it a code.</p>
      <CodeField value={otp} onChange={setOtp} />
      <PasswordField label="New password" autoComplete="new-password" value={password} onChange={setPassword} />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button type="submit" disabled={f.busy || otp.length !== 6}>{f.busy ? "Saving…" : "Save new password"}</Button>
    </form>
  );
}
