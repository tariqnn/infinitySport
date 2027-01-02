"use client";

import { useState, type FormEvent } from "react";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { isValidPhoneNumber } from "../../../lib/phoneValidation";
import { tr } from "../../../lib/translations";
import { useLanguage } from "../LanguageProvider";

const INBOX = "infinitysportsacademyjo@gmail.com";
const EMPTY = { name: "", email: "", phone: "", message: "" };

/** One contact form for the home page and the contact page. */
export function ContactForm({ askPhone = false }: { askPhone?: boolean }) {
  const { language, t } = useLanguage();
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [note, setNote] = useState("");
  const [byHand, setByHand] = useState(false);
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;
    if (form.phone.trim() && !isValidPhoneNumber(form.phone.trim().replace(/^00/, "+").replace(/^0/, "+962")).valid) {
      setState("error");
      setNote(t("Please check the phone number.", "يرجى التأكد من رقم الهاتف."));
      return;
    }
    setState("sending");
    setNote("");
    setByHand(false);
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!response.ok) throw new Error(`Contact form answered ${response.status}`);
      setState("success");
      setNote(t("Sent. We will get back to you soon.", "تم الإرسال. سنرد عليك قريبًا."));
      setForm(EMPTY);
    } catch (error) {
      console.error("Contact request error", error);
      setState("error");
      setByHand(true);
      setNote(t("We could not send it from here. Your words are kept: send them from your own email, or call us.", "تعذّر الإرسال من هنا. كلماتك محفوظة: أرسلها من بريدك الإلكتروني أو اتصل بنا."));
    }
  };
  const field = (key: keyof typeof form) => ({ name: key, value: form[key], onChange: (event: { target: { value: string } }) => setForm((now) => ({ ...now, [key]: event.target.value })) });
  return (
    <form onSubmit={send} className="ih-form ih-up">
      <label>{tr(language, "home_contact_name")}<input type="text" autoComplete="name" required {...field("name")} /></label>
      <label>{tr(language, "home_contact_email")}<input type="email" autoComplete="email" required {...field("email")} /></label>
      {askPhone ? <label>{t("Phone (optional)", "الهاتف (اختياري)")}<input type="tel" dir="ltr" autoComplete="tel" placeholder="+962 7 9000 2200" {...field("phone")} /></label> : null}
      <label>{tr(language, "home_contact_message")}<textarea rows={4} required {...field("message")} /></label>
      <button type="submit" className="ih-button" disabled={state === "sending"}>{state === "sending" ? tr(language, "home_contact_sending") : tr(language, "home_contact_send")}<ArrowRightIcon /></button>
      <p role="status" data-state={state}>{note}</p>
      {byHand ? (
        <div className="ih-actions">
          <a className="ih-button ih-button-dark" href={`mailto:${INBOX}?subject=${encodeURIComponent(`Website message from ${form.name}`)}&body=${encodeURIComponent([form.message, "", form.name, form.phone].join("\n").trim())}`}>{t("Open my email", "افتح بريدي")}</a>
          <a className="ih-button ih-button-dark" href="tel:+962796244059" dir="ltr">07 9624 4059</a>
        </div>
      ) : null}
    </form>
  );
}
