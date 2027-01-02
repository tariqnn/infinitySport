"use client";

import { useState, type FormEvent } from "react";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { isValidPhoneNumber } from "../../../lib/phoneValidation";
import { tr } from "../../../lib/translations";
import { useLanguage } from "../LanguageProvider";

const EMPTY = { name: "", email: "", phone: "", message: "" };

/** One contact form for the home page and the contact page. */
export function ContactForm({ askPhone = false }: { askPhone?: boolean }) {
  const { language, t } = useLanguage();
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [note, setNote] = useState("");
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
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!response.ok) throw new Error(`Contact form answered ${response.status}`);
      setState("success");
      setNote(t("Sent. We will get back to you soon.", "تم الإرسال. سنرد عليك قريبًا."));
      setForm(EMPTY);
    } catch (error) {
      console.error("Contact request error", error);
      setState("error");
      setNote(t("Your message could not be sent. Please call us on 07 9624 4059.", "تعذّر إرسال رسالتك. يرجى الاتصال بنا على 4059 9624 07."));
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
    </form>
  );
}
