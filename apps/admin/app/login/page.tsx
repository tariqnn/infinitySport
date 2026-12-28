"use client";

import Image from "next/image";
import { FormEvent, useState } from "react";
import { sendFirebasePasswordReset, signInWithFirebaseEmail } from "../../lib/firebaseWebAuth";

export default function AdminLoginPage() {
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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f1f5fb] px-5 py-12 text-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_12%_8%,rgba(30,99,255,.14),transparent_40%),radial-gradient(ellipse_at_90%_90%,rgba(13,148,136,.12),transparent_38%)]" />
      <section className="relative w-full max-w-[460px] rounded-[28px] border border-white/80 bg-white/85 p-7 shadow-[0_28px_80px_rgba(15,23,42,.14)] backdrop-blur-2xl sm:p-10">
        <div className="mb-9 flex items-center gap-4">
          <Image src="/infinity-logo.png" alt="Infinity Sports" width={120} height={80} className="h-14 w-auto object-contain" priority />
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">Infinity Sport</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[.2em] text-slate-500">Admin console</p>
          </div>
        </div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-blue-700">Secure access</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Sign in to manage Infinity Sport content and operations.</p>
        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="admin-email" className="mb-2 block text-sm font-semibold text-slate-800">Email</label>
            <input id="admin-email" name="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20" />
          </div>
          <div>
            <label htmlFor="admin-password" className="mb-2 block text-sm font-semibold text-slate-800">Password</label>
            <input id="admin-password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20" />
          </div>
          <div className="flex justify-end">
            <button type="button" disabled={loading} onClick={resetPassword} className="text-sm font-semibold text-blue-700 underline-offset-4 hover:underline disabled:opacity-60">Forgot password?</button>
          </div>
          {error && <p role="alert" aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}
          <button type="submit" disabled={loading} className="flex h-12 w-full items-center justify-center rounded-xl bg-[#123a83] px-4 text-sm font-semibold text-white shadow-md shadow-blue-950/15 transition hover:bg-[#174ca8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-wait disabled:opacity-70">{loading ? "Signing in…" : "Sign in to admin"}</button>
        </form>
        <p className="mt-7 text-center text-xs text-slate-500">Authorized staff only · Your session expires after 12 hours</p>
      </section>
    </main>
  );
}
