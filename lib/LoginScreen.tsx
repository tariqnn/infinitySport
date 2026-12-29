"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";

type Lang = "en" | "ar";
type App = "portal" | "admin";

const COPY = {
  en: {
    portal: {
      place: "Staff portal",
      title: "Run the whole academy from one place.",
      text: "Bookings, registrations, videos and payments for the Infinity Sports team.",
      submit: "Sign in to the portal",
    },
    admin: {
      place: "Admin",
      title: "Keep Infinity Sports ready for game day.",
      text: "Courts, coaches, events and everything families see on the website.",
      submit: "Sign in to admin",
    },
    welcome: "Welcome back",
    hint: "Use your staff email and password.",
    email: "Email",
    password: "Password",
    show: "Show",
    hide: "Hide",
    showPassword: "Show password",
    hidePassword: "Hide password",
    forgot: "Forgot password?",
    working: "Signing in…",
    needEmail: "Type your email first, then press Forgot password.",
    sent: "If this email has an account, a link to choose a new password is on its way. Check Spam too.",
    failed: "Sign-in failed. Try again.",
    footer: "Staff only. You stay signed in for 12 hours.",
    other: "العربية",
  },
  ar: {
    portal: {
      place: "بوابة الموظفين",
      title: "أدِر الأكاديمية كلها من مكان واحد.",
      text: "الحجوزات والتسجيلات والفيديوهات والدفعات لفريق إنفينيتي سبورتس.",
      submit: "الدخول إلى البوابة",
    },
    admin: {
      place: "الإدارة",
      title: "إنفينيتي سبورتس جاهزة ليوم المباراة.",
      text: "الملاعب والمدربون والفعاليات وكل ما تراه العائلات على الموقع.",
      submit: "الدخول إلى الإدارة",
    },
    welcome: "أهلاً بعودتك",
    hint: "استخدم بريدك وكلمة مرورك في العمل.",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    show: "إظهار",
    hide: "إخفاء",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    forgot: "نسيت كلمة المرور؟",
    working: "جارٍ الدخول…",
    needEmail: "اكتب بريدك أولاً ثم اضغط نسيت كلمة المرور.",
    sent: "إذا كان لهذا البريد حساب، فسيصلك رابط لاختيار كلمة مرور جديدة. تحقق من البريد غير المرغوب أيضاً.",
    failed: "تعذّر الدخول. حاول مرة أخرى.",
    footer: "للموظفين فقط. تبقى مسجلاً لمدة 12 ساعة.",
    other: "English",
  },
} as const;

const CSS = `
.ls{display:grid;min-height:100vh;min-height:100dvh;background:#fff;color:#0b1730;color-scheme:light}
.ls-photo{position:relative;overflow:hidden;background:#07101f;min-height:250px}
.ls-photo img{object-fit:cover}
.ls-photo[data-app=portal] img{object-position:94% 50%}
.ls-photo[data-app=admin] img{object-position:50% 30%}
.ls-photo:after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgba(5,12,26,.92),rgba(5,12,26,.35) 55%,rgba(5,12,26,.12))}
.ls-say{position:absolute;inset-inline:0;bottom:0;z-index:1;padding:0 24px 56px;color:#fff}
.ls-say h2{margin:0;max-width:15ch;font-family:var(--font-display),var(--font-sans),sans-serif;font-size:28px;line-height:1.12;font-weight:700;letter-spacing:-.02em;color:#fff;text-wrap:balance}
.ls-say p{display:none;margin:16px 0 0;max-width:40ch;font-size:17px;line-height:1.6;color:#d3dcea}
.ls-side{position:relative;z-index:2;display:flex;flex-direction:column;margin-top:-28px;padding:24px 24px 28px;border-radius:28px 28px 0 0;background:#fff}
.ls-top{display:flex;align-items:center;justify-content:space-between;gap:16px}
.ls-brand{display:flex;align-items:center;gap:14px}
.ls-brand img{height:84px;width:auto;margin:-10px;margin-inline-start:-18px}
.ls-brand span{padding-inline-start:14px;border-inline-start:1px solid #dbe3ef;font-size:14px;font-weight:600;color:#4a5872;white-space:nowrap}
.ls-lang{min-height:44px;padding:0 16px;border:1px solid #d5deeb;border-radius:999px;background:#fff;color:#0b1730;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ls-lang:hover{border-color:#0b3f9c}
.ls-form{width:100%;max-width:400px;margin:auto;padding:32px 0}
.ls-form h1{margin:0;font-family:var(--font-display),var(--font-sans),sans-serif;font-size:34px;line-height:1.15;font-weight:700;letter-spacing:-.025em;color:#0b1730}
.ls-hint{margin:8px 0 28px;font-size:16px;color:#4a5872}
.ls-form label{display:block;margin-bottom:8px;font-size:14px;font-weight:600;color:#1c2a45}
.ls-field{position:relative;margin-bottom:20px}
.ls .ls-field input{display:block;width:100%;height:54px;padding:0 16px;border:1px solid #c6d1e1;border-radius:14px;background:#fff;color:#0b1730;font-size:16px;outline:none;box-shadow:none;transition:border-color .15s,box-shadow .15s}
.ls .ls-field input:focus{border-color:#0b4fd0;box-shadow:0 0 0 4px rgba(11,79,208,.14)}
.ls .ls-field input[name=password]{padding-inline-end:88px}
.ls-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.ls-row label{margin:0}
.ls-link{padding:4px 0;border:0;background:none;color:#0b4fd0;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ls-link:hover{text-decoration:underline;text-underline-offset:4px}
.ls-show{position:absolute;bottom:5px;inset-inline-end:5px;height:44px;padding:0 14px;border:0;border-radius:10px;background:none;color:#4a5872;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ls-show:hover{background:#f0f4fa;color:#0b1730}
.ls-note{margin:0 0 20px;padding:14px 16px;border-radius:14px;font-size:14px;line-height:1.55}
.ls-note[role=alert]{background:#fdecec;color:#8f1622}
.ls-note[role=status]{background:#e6f6ef;color:#0d5c3d}
.ls-go{display:flex;align-items:center;justify-content:center;width:100%;height:56px;border:0;border-radius:14px;background:#0b3f9c;color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer;transition:background .15s,transform .15s}
.ls-go:hover{background:#0a347f}
.ls-go:active{transform:translateY(1px)}
.ls button:disabled{cursor:wait;opacity:.65}
.ls button:focus-visible{outline:3px solid #0b4fd0;outline-offset:3px}
.ls-foot{margin:0;font-size:13px;color:#5b6881;text-align:center}
.ls[dir=rtl] h1,.ls[dir=rtl] .ls-say h2{letter-spacing:0;line-height:1.3}
@media (min-width:960px){
.ls{grid-template-columns:minmax(0,1.15fr) minmax(460px,.85fr)}
.ls-say{padding:0 56px 64px}
.ls-say h2{font-size:clamp(42px,4.4vw,68px);line-height:1.02;letter-spacing:-.035em}
.ls-say p{display:block}
.ls-side{margin:0;padding:32px 48px;border-radius:0}
.ls-form h1{font-size:40px}
}
@media (max-height:720px) and (max-width:959px){.ls-photo{min-height:180px}}
@media (prefers-reduced-motion:no-preference){
.ls-photo img{animation:ls-in 1.6s cubic-bezier(.2,.75,.25,1) both}
@keyframes ls-in{from{transform:scale(1.06)}to{transform:none}}
}
`;

export function LoginScreen({ app, photo, signIn, sendReset }: {
  app: App;
  photo: string;
  signIn: (email: string, password: string) => Promise<string>;
  sendReset: (email: string) => Promise<unknown>;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const t = COPY[lang];

  useEffect(() => {
    try {
      if (window.localStorage.getItem("infinity-login-lang") === "ar") setLang("ar");
    } catch {}
  }, []);

  function switchLanguage() {
    const next = lang === "en" ? "ar" : "en";
    setLang(next);
    setError("");
    setNotice("");
    try {
      window.localStorage.setItem("infinity-login-lang", next);
    } catch {}
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const idToken = await signIn(email.trim(), password);
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t.failed);
      const requested = new URLSearchParams(window.location.search).get("next") || "/";
      window.location.replace(requested.startsWith("/") && !requested.startsWith("//") ? requested : "/");
    } catch (cause) {
      setError(lang === "en" && cause instanceof Error && cause.message ? cause.message : t.failed);
      setLoading(false);
    }
  }

  async function resetPassword() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError(t.needEmail);
      return;
    }
    setLoading(true);
    // The answer is the same either way, so nobody can test which emails have an account.
    await sendReset(email.trim()).catch(() => undefined);
    setNotice(t.sent);
    setLoading(false);
  }

  return (
    <main className="ls" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="ls-photo" data-app={app}>
        <Image src={photo} alt="" fill priority sizes="(min-width: 960px) 58vw, 100vw" />
        <div className="ls-say">
          <h2>{t[app].title}</h2>
          <p>{t[app].text}</p>
        </div>
      </div>
      <section className="ls-side">
        <div className="ls-top">
          <div className="ls-brand">
            <Image src="/infinity-logo.png" alt="Infinity Sports" width={120} height={80} priority />
            <span>{t[app].place}</span>
          </div>
          <button type="button" className="ls-lang" lang={lang === "en" ? "ar" : "en"} onClick={switchLanguage}>{t.other}</button>
        </div>
        <form className="ls-form" onSubmit={submit}>
          <h1>{t.welcome}</h1>
          <p className="ls-hint">{t.hint}</p>
          <div className="ls-field">
            <label htmlFor="login-email">{t.email}</label>
            <input id="login-email" name="email" type="email" dir="ltr" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="ls-row">
            <label htmlFor="login-password">{t.password}</label>
            <button type="button" className="ls-link" disabled={loading} onClick={resetPassword}>{t.forgot}</button>
          </div>
          <div className="ls-field">
            <input id="login-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            <button type="button" className="ls-show" aria-label={visible ? t.hidePassword : t.showPassword} onClick={() => setVisible(!visible)}>{visible ? t.hide : t.show}</button>
          </div>
          {error && <p role="alert" className="ls-note">{error}</p>}
          {notice && <p role="status" className="ls-note">{notice}</p>}
          <button type="submit" className="ls-go" disabled={loading}>{loading ? t.working : t[app].submit}</button>
        </form>
        <p className="ls-foot">{t.footer}</p>
      </section>
    </main>
  );
}
