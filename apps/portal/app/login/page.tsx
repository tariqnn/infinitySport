"use client";

import Image from "next/image";
import { FormEvent, useState } from "react";
import { sendFirebasePasswordReset, signInWithFirebaseEmail } from "../../lib/firebaseWebAuth";

export default function PortalLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const idToken = await signInWithFirebaseEmail(email.trim(), password);
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Sign-in failed. Try again.");
      const requested = new URLSearchParams(window.location.search).get("next") || "/";
      window.location.replace(requested.startsWith("/") && !requested.startsWith("//") ? requested : "/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Try again.");
      setLoading(false);
    }
  }

  async function resetPassword() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    try {
      await sendFirebasePasswordReset(email.trim());
      setNotice("If this email belongs to a Firebase account, a password reset link is on its way.");
    } catch {
      setNotice("If this email belongs to a Firebase account, a password reset link is on its way.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080d15] px-5 py-12 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_10%,rgba(56,123,255,.23),transparent_40%),radial-gradient(ellipse_at_85%_88%,rgba(37,200,192,.19),transparent_37%)]" />
      <section className="relative w-full max-w-[460px] rounded-[28px] border border-white/10 bg-slate-950/65 p-7 shadow-[0_30px_100px_rgba(0,0,0,.5)] backdrop-blur-2xl sm:p-10">
        <div className="mb-9 flex items-center gap-4">
          <Image src="/infinity-logo.png" alt="Infinity Sports" width={120} height={80} className="h-14 w-auto object-contain" priority />
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">Infinity Sport</p>
            <p className="mt-1 text-xs font-medium uppercase tracking-[.2em] text-slate-400">Staff workspace</p>
          </div>
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-teal-300">Portal access</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">Sign in to continue to the Infinity operations portal.</p>
        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="portal-email" className="mb-2 block text-sm font-medium text-slate-200">Email</label>
            <input id="portal-email" name="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-12 w-full rounded-xl border border-white/15 bg-white/[.06] px-4 text-base text-white outline-none transition focus:border-teal-300 focus:ring-2 focus:ring-teal-300/25" />
          </div>
          <div>
            <label htmlFor="portal-password" className="mb-2 block text-sm font-medium text-slate-200">Password</label>
            <input id="portal-password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-white/15 bg-white/[.06] px-4 text-base text-white outline-none transition focus:border-teal-300 focus:ring-2 focus:ring-teal-300/25" />
          </div>
          <div className="flex justify-end">
            <button type="button" disabled={loading} onClick={resetPassword} className="text-sm font-semibold text-teal-200 underline-offset-4 hover:underline disabled:opacity-60">Forgot password?</button>
          </div>
          {error && <p role="alert" aria-live="polite" className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">{notice}</p>}
          <button type="submit" disabled={loading} className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-teal-500 px-4 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-200 disabled:cursor-wait disabled:opacity-70">{loading ? "Signing in…" : "Sign in to portal"}</button>
        </form>
        <p className="mt-7 text-center text-xs text-slate-400">Authorized staff only · Your session expires after 12 hours</p>
      </section>
    </main>
  );
}
