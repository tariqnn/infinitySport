"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Archivo } from "next/font/google";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { DEFAULT_HOME_MEDIA, type LandingContent } from "@infinity/types";
import { isVideo } from "../../lib/media";
import { tr } from "../../lib/translations";
import { Clip } from "./HomeMedia";
import { useLanguage } from "./LanguageProvider";
import { Photo } from "./Photo";
import { Courts } from "./home/Courts";
import { Phones } from "./home/Phones";
import { Ribbon } from "./home/Ribbon";
import { useProgress, useReveal } from "./home/useProgress";
import { words } from "./home/words";
import "./home/home.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-wide", display: "swap" });
/** The academy's own film without its title cards, so three parts of it can run side by side. */
const HERO_VIDEO_FALLBACK_PATH = "/home-app-film.mp4";
/** Times and prices change often, so the home page leaves them to the programs and booking pages. */
const HAS_TIME_OR_PRICE = /\d\s*(?:am|pm|jod|jd|د\.أ|دينار)|\d{1,2}:\d{2}/i;
const isGymnastics = (value?: string) => (value || "").toLowerCase().includes("gymnast");

export function HomeContent({ content }: { content: LandingContent }) {
  const { language } = useLanguage();
  const t = words(language);
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const session = useRef<HTMLElement>(null);
  const flight = useRef(0);
  const rest = useRef(0);
  useProgress(hero, (p) => { flight.current = Math.min(1, p / 0.62); });
  useProgress(session);
  useReveal(root);

  const top = content.hero;
  const video = top.backgroundVideoUrl?.trim() || (top.backgroundImageUrl?.trim() ? "" : HERO_VIDEO_FALLBACK_PATH);
  const programs = content.programs.filter((one) => one.isActive !== false && !isGymnastics(one.sportType) && !isGymnastics(one.title)).slice(0, 6);
  const facilities = content.facilityHighlights.filter((one) => !isGymnastics(one.id) && !isGymnastics(one.name));
  const events = content.events.filter((one) => one.isActive !== false && new Date(one.endAt ?? one.date).getTime() > Date.now()).slice(0, 3);
  const news = (content.announcements ?? []).filter((one) => one.isActive !== false).slice(0, 6);
  // A file that is gone leaves the card with its words only.
  const [missing, setMissing] = useState<string[]>([]);
  const pictureOf = (url?: string) => (url && !missing.includes(url) ? url : undefined);
  const media = content.homeMedia ?? DEFAULT_HOME_MEDIA;

  return (
    <div ref={root} className={`ih ${archivo.variable}`}>
      <section ref={hero} id="home" className="ih-hero">
        <div className="ih-stage">
          <div className="ih-film" aria-hidden="true">
            {video ? [0.0, 1.2, 2.4].map((from) => <video key={from} src={video} autoPlay muted loop playsInline poster="/hero-video-poster.jpg" data-from={from} onLoadedMetadata={(event) => { event.currentTarget.currentTime = from % (event.currentTarget.duration || 1); }} />) : <Photo src={top.backgroundImageUrl!} alt="" sizes="100vw" className="object-cover" />}
            <p>{t.film}</p>
          </div>
          <Ribbon progress={flight} />
          <h1 className="ih-big">
            {t.big.map((word, i) => <span key={word} className={`ih-word ih-word-${i}`}><i style={{ animationDelay: `${0.25 + i * 0.16}s` }}>{word}</i></span>)}
          </h1>
          <div className="ih-lead">
            <p>{top.title?.trim() ? <b dir="auto">{top.title}</b> : null}<span dir="auto">{top.subtitle?.trim() || tr(language, "home_tagline")}</span></p>
            <div className="ih-actions">
              <Link href={top.primaryCtaLink || "/sports"} className="ih-button">{top.primaryCtaLabel || tr(language, "home_explore_programs")}<ArrowRightIcon /></Link>
              <a href="#app" className="ih-button ih-button-line">{t.getApp}</a>
            </div>
          </div>
        </div>
      </section>

      {media.length ? (
        <section ref={session} id="gallery" className="ih-session" style={{ "--n": media.length } as React.CSSProperties}>
          <div className="ih-session-view">
            <h2 className="ih-title">{t.session}</h2>
            <ul className="ih-track">
              {media.map((item, i) => (
                <li key={`${item.url}-${i}`} style={{ "--i": i } as React.CSSProperties}>
                  {isVideo(item.url) ? <Clip src={item.url} label={item.title || "Infinity Sports"} /> : <Photo src={item.url} alt={item.title || "Infinity Sports"} sizes="(max-width: 640px) 78vw, 480px" className="object-cover" />}
                  {item.showTitle && item.title ? <p dir="auto">{item.title}</p> : null}
                </li>
              ))}
            </ul>
            <span className="ih-bar" aria-hidden="true"><i /></span>
          </div>
        </section>
      ) : null}

      <section id="who-we-are" className="ih-who">
        <h2 className="ih-title ih-up">{tr(language, "home_who_we_are")}</h2>
        <div>
          <p className="ih-up">{tr(language, "home_about_desc")}</p>
          <p className="ih-up">{tr(language, "home_about_desc2")}</p>
        </div>
        {content.highlights.length ? (
          <ul id="services">
            {content.highlights.map((value) => <li key={value.id || value.title} className="ih-up"><Link href="/offerings"><b dir="auto">{value.title}</b><span dir="auto">{value.description}</span></Link></li>)}
          </ul>
        ) : null}
      </section>

      <Courts partner={content.volleyballPartner?.trim() ? `${tr(language, "home_powered_by")} ${content.volleyballPartner.trim()}` : ""} facilities={facilities} title={t.courts} book={t.book} />

      <section id="programs" className="ih-programs">
        <h2 className="ih-title ih-up">{t.programs}</h2>
        <ul>
          {programs.map((program, i) => (
            <li key={program.id} className="ih-up" style={{ transitionDelay: `${i * 70}ms` }}>
              <Link href={program.link || "/sports"}>
                <b dir="auto">{program.title}</b>
                <span dir="auto">{HAS_TIME_OR_PRICE.test(program.description ?? "") ? "" : program.description}</span>
                <ArrowRightIcon />
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/sports" className="ih-button ih-button-dark ih-up">{t.allPrograms}<ArrowRightIcon /></Link>
      </section>

      {news.length ? (
        <section id="news" className="ih-news">
          <h2 className="ih-title ih-up">{t.news}</h2>
          <ul data-count={news.length}>
            {news.map((item) => (
              <li key={item.id} className="ih-up">
                {pictureOf(item.imageUrl) ? <div className="ih-news-picture">{isVideo(item.imageUrl!) ? <Clip src={item.imageUrl!} label={item.title} /> : <Photo src={item.imageUrl!} alt={item.title} sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" onError={() => setMissing((now) => [...now, item.imageUrl!])} />}</div> : null}
                <Link href={`/news/${encodeURIComponent(item.id)}`}>
                  <h3 dir="auto">{item.title}</h3>
                  <p dir="auto">{item.message}</p>
                  <span>{t.more}<ArrowRightIcon /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Phones />

      {events.length ? (
        <section id="events" className="ih-events">
          <h2 className="ih-title ih-up">{t.next}</h2>
          <ul>
            {events.map((event) => (
              <li key={event.id} className="ih-up">
                <Link href="/events">
                  <time dateTime={String(event.date)}>{new Date(event.date).toLocaleDateString(language === "ar" ? "ar-JO" : "en-GB", { day: "numeric", month: "short" })}</time>
                  <b dir="auto">{event.title}</b>
                  <span dir="auto">{event.location ?? "Infinity Sports"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="contact" className="ih-contact">
        <div className="ih-contact-loop"><Ribbon progress={rest} calm /></div>
        <div className="ih-contact-words ih-up">
          <h2 className="ih-title">{t.talk}</h2>
          <p>{t.talkLead}</p>
          {content.footer ? <p className="ih-where"><b>{content.footer.address}</b><a href={`tel:${content.footer.phone.replace(/\s/g, "")}`} dir="ltr">{content.footer.phone}</a></p> : null}
        </div>
        <ContactForm />
      </section>
    </div>
  );
}

function ContactForm() {
  const { language } = useLanguage();
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [note, setNote] = useState("");
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setNote("");
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!response.ok) throw new Error("Failed to submit form");
      const result = await response.json();
      setState("success");
      setNote(`${tr(language, "home_contact_success")} ${result.submission.recipient}.`);
      setForm({ name: "", email: "", message: "" });
    } catch (error) {
      console.error("Contact request error", error);
      setState("error");
      setNote(tr(language, "home_contact_error"));
    }
  };
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm((now) => ({ ...now, [key]: event.target.value })), required: true });
  return (
    <form onSubmit={send} className="ih-form ih-up">
      <label>{tr(language, "home_contact_name")}<input type="text" autoComplete="name" {...field("name")} /></label>
      <label>{tr(language, "home_contact_email")}<input type="email" autoComplete="email" {...field("email")} /></label>
      <label>{tr(language, "home_contact_message")}<textarea rows={4} {...field("message")} /></label>
      <button type="submit" className="ih-button" disabled={state === "sending"}>{state === "sending" ? tr(language, "home_contact_sending") : tr(language, "home_contact_send")}<ArrowRightIcon /></button>
      <p role="status">{note}</p>
    </form>
  );
}
