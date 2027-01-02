"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLanguage } from "../_components/LanguageProvider";

// Public web key of the Infinity Sports Firebase project, the same one the portal and the apps use.
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyD9zXb_5drVmFPNPxqD14awK02DgspcWH8";
const MIN_LENGTH = 8;
const APPS = [
  { key: "portal", url: "https://portal.infinitysportsjo.com/login", en: "Open the portal", ar: "افتح البوابة" },
  { key: "admin", url: "https://admin.infinitysportsjo.com/login", en: "Open the admin console", ar: "افتح لوحة الإدارة" },
] as const;

type Reply = { email?: string; newEmail?: string; requestType?: string; idToken?: string };
type View = "loading" | "password" | "confirm" | "done" | "expired" | "sent";

class AccountError extends Error {}

async function call(method: string, body: Record<string, unknown>): Promise<Reply> {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = (await response.json().catch(() => ({}))) as Reply & { error?: { message?: string } };
  if (!response.ok) throw new AccountError(result.error?.message ?? "UNKNOWN");
  return result;
}

/** Which staff apps this person can open. Only used to show the right buttons. */
function staffApps(idToken: string | undefined): string[] {
  try {
    const part = (idToken ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const access = JSON.parse(atob(part)).infinityAccess;
    return access && typeof access === "object" ? Object.keys(access) : [];
  } catch {
    return [];
  }
}

const isDeadLink = (error: unknown) => error instanceof AccountError && /OOB_CODE|USER_DISABLED|USER_NOT_FOUND|EMAIL_NOT_FOUND/.test(error.message);

export function AccountAction() {
  const { language, setLanguage, t } = useLanguage();
  const [view, setView] = useState<View>("loading");
  const [mode, setMode] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [apps, setApps] = useState<string[]>([]);

  const failed = () => t("We could not connect. Check your internet and try again.", "تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.");

  async function check(link: string) {
    setError("");
    try {
      const result = await call("resetPassword", { oobCode: link });
      setEmail(result.newEmail || result.email || "");
      setView(result.requestType === "PASSWORD_RESET" ? "password" : "confirm");
    } catch (cause) {
      if (isDeadLink(cause)) setView("expired");
      else setError(failed());
    }
  }

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const link = query.get("oobCode") ?? "";
    setMode(query.get("mode") ?? "");
    setCode(link);
    if (!link) { setView("expired"); return; }
    // The code works like a key, so it should not stay in the address bar or the history.
    window.history.replaceState(null, "", window.location.pathname);
    void check(link);
    // The link is read once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); }
    catch (cause) {
      if (isDeadLink(cause)) setView("expired");
      else if (cause instanceof AccountError && /WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET/.test(cause.message)) setError(t("Choose a stronger password.", "اختر كلمة مرور أقوى."));
      else if (cause instanceof AccountError && /TOO_MANY/.test(cause.message)) setError(t("Too many tries. Wait a few minutes and try again.", "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى."));
      else setError(failed());
    } finally { setBusy(false); }
  }

  const savePassword = (event: FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_LENGTH) { setError(t(`Use at least ${MIN_LENGTH} characters.`, `استخدم ${MIN_LENGTH} أحرف على الأقل.`)); return; }
    void run(async () => {
      await call("resetPassword", { oobCode: code, newPassword: password });
      // The password is saved already, so a problem here must not look like a failure.
      const signedIn = await call("signInWithPassword", { email, password, returnSecureToken: true }).catch(() => ({} as Reply));
      setApps(staffApps(signedIn.idToken));
      setPassword(""); setView("done");
    });
  };
  const confirmEmail = () => run(async () => { await call("update", { oobCode: code }); setView("done"); });
  const sendNewLink = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      try { await call("sendOobCode", { requestType: "PASSWORD_RESET", email: email.trim() }); }
      catch (cause) { if (!(cause instanceof AccountError && /EMAIL_NOT_FOUND/.test(cause.message))) throw cause; }
      setView("sent");
    });
  };

  const input = "h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none transition focus:border-[#141aff] focus:ring-4 focus:ring-[#141aff]/15";
  const primary = "flex min-h-12 w-full items-center justify-center rounded-xl bg-[#141aff] px-5 py-3 text-base font-bold text-white transition hover:bg-[#050a2b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141aff] disabled:opacity-60";
  const heading = (title: string, text: ReactNode) => <>
    <h1 className="text-2xl [font-family:var(--font-wide),var(--font-ar)] [font-stretch:118%] font-extrabold leading-tight text-slate-900 sm:text-3xl">{title}</h1>
    <p className="mt-3 text-base leading-7 text-slate-600">{text}</p>
  </>;
  const address = <bdi className="break-all font-semibold text-slate-900">{email}</bdi>;

  return (
    <div className="fixed inset-0 z-[1000] overflow-y-auto bg-[#050a2b]" style={language === "ar" ? { fontFamily: "var(--font-ar), sans-serif" } : undefined}>
      <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col justify-center px-4 py-8">
        <section className="overflow-hidden rounded-3xl bg-white shadow-[0_24px_70px_rgba(11,23,51,.16)]">
          <div className="h-2 bg-gradient-to-r from-[#141aff] via-[#4dd4c4] to-[#60d066]" />
          <div className="p-6 sm:p-9">
            <div className="mb-8 flex items-center justify-between gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/email-logo.png" alt="Infinity Sports" width={124} height={68} className="h-[68px] w-auto" />
              <button type="button" lang={language === "ar" ? "en" : "ar"} onClick={() => { setError(""); setLanguage(language === "ar" ? "en" : "ar"); }} className="min-h-11 rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">{language === "ar" ? "English" : "العربية"}</button>
            </div>

            <div aria-live="polite">
              {view === "loading" && !error && <p role="status" className="py-8 text-center text-slate-600">{t("Checking your link…", "جارٍ التحقق من الرابط…")}</p>}
              {view === "loading" && error && <>
                <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>
                <button type="button" onClick={() => void check(code)} className={`${primary} mt-5`}>{t("Try again", "حاول مرة أخرى")}</button>
              </>}

              {view === "password" && <>
                {heading(t("Choose your password", "اختر كلمة المرور"), <>{t("For", "للحساب")} {address}</>)}
                <form onSubmit={savePassword} className="mt-7 space-y-5">
                  <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
                  <div>
                    <label htmlFor="new-password" className="mb-2 block text-sm font-semibold text-slate-800">{t("New password", "كلمة المرور الجديدة")}</label>
                    <div className="relative">
                      <input id="new-password" name="new-password" type={visible ? "text" : "password"} dir="ltr" autoComplete="new-password" required value={password} aria-describedby="password-hint" onChange={(event) => setPassword(event.target.value)} className={`${input} pe-20 ${language === "ar" ? "text-right" : ""}`} />
                      <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)} className="absolute inset-y-0 end-0 px-4 text-sm font-semibold text-[#141aff]">{visible ? t("Hide", "إخفاء") : t("Show", "إظهار")}</button>
                    </div>
                    <p id="password-hint" className="mt-2 text-sm text-slate-500">{t(`At least ${MIN_LENGTH} characters.`, `${MIN_LENGTH} أحرف على الأقل.`)}</p>
                  </div>
                  {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
                  <button type="submit" disabled={busy} className={primary}>{busy ? t("Saving…", "جارٍ الحفظ…") : t("Save password", "حفظ كلمة المرور")}</button>
                </form>
              </>}

              {view === "confirm" && <>
                {heading(mode === "recoverEmail" ? t("Restore your email address", "استعادة بريدك الإلكتروني") : t("Confirm your email address", "تأكيد بريدك الإلكتروني"), address)}
                {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
                <button type="button" disabled={busy} onClick={() => void confirmEmail()} className={`${primary} mt-7`}>{busy ? t("Please wait…", "يرجى الانتظار…") : t("Confirm", "تأكيد")}</button>
              </>}

              {view === "done" && <>
                <span aria-hidden="true" className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</span>
                {heading(t("You are all set", "تم بنجاح"), apps.length
                  ? t("Your password is saved. You can sign in now.", "تم حفظ كلمة المرور. يمكنك تسجيل الدخول الآن.")
                  : t("Go back to the Infinity Sports app or page where you sign in.", "ارجع إلى تطبيق أو صفحة Infinity Sports وسجّل الدخول."))}
                <div className="mt-7 space-y-3">{APPS.filter((app) => apps.includes(app.key)).map((app) => <a key={app.key} href={app.url} className={primary}>{t(app.en, app.ar)}</a>)}</div>
              </>}

              {view === "expired" && <>
                {heading(t("This link no longer works", "هذا الرابط لم يعد صالحًا"), t("Links work once and only for a short time. Enter your email and we will send a new one.", "يعمل الرابط مرة واحدة ولمدة قصيرة. أدخل بريدك الإلكتروني لنرسل لك رابطًا جديدًا."))}
                <form onSubmit={sendNewLink} className="mt-7 space-y-5">
                  <div>
                    <label htmlFor="account-email" className="mb-2 block text-sm font-semibold text-slate-800">{t("Email", "البريد الإلكتروني")}</label>
                    <input id="account-email" type="email" dir="ltr" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={`${input} ${language === "ar" ? "text-right" : ""}`} />
                  </div>
                  {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
                  <button type="submit" disabled={busy} className={primary}>{busy ? t("Sending…", "جارٍ الإرسال…") : t("Send a new link", "إرسال رابط جديد")}</button>
                </form>
              </>}

              {view === "sent" && heading(t("Check your email", "تحقق من بريدك الإلكتروني"), t("If this email has an account, a new link is on its way. Check the spam folder too.", "إذا كان لهذا البريد حساب، فسيصلك رابط جديد. تحقق أيضًا من مجلد الرسائل غير المرغوب فيها."))}
            </div>
          </div>
        </section>
        <p className="mt-6 text-center text-sm text-slate-200">Infinity Sports · <bdi dir="ltr">+962 7 9624 4059</bdi></p>
      </div>
    </div>
  );
}
