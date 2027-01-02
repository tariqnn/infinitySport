"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { DEFAULT_HOME_MEDIA, type LandingContent } from "@infinity/types";
import { isVideo } from "../../lib/media";
import { tr } from "../../lib/translations";
import { Clip } from "./HomeMedia";
import { useLanguage } from "./LanguageProvider";
import { Photo } from "./Photo";
import { ContactForm } from "./home/ContactForm";
import { Courts } from "./home/Courts";
import { Phones } from "./home/Phones";
import { Ribbon } from "./home/Ribbon";
import { useProgress, useReveal } from "./home/useProgress";
import { words } from "./home/words";

/** The academy's own film without its title cards. The wide one is three parts of it side by side. */
const FILM = "/home-app-film.mp4", FILM_WIDE = "/home-app-film-wide.mp4";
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
  const film = useRef<HTMLDivElement>(null);
  useProgress(hero, (p) => {
    flight.current = Math.min(1, p / 0.62);
    const box = film.current, player = box?.querySelector("video");
    box?.classList.toggle("on", p > 0.33);
    box?.classList.toggle("full", p > 0.82);
    // The film runs only while somebody can see it.
    if (!player) return;
    if (p > 0.3 && p < 1) { if (player.paused) player.play().catch(() => undefined); } else if (!player.paused) player.pause();
  });
  useProgress(session);
  useReveal(root);

  const top = content.hero;
  const video = top.backgroundVideoUrl?.trim() || (top.backgroundImageUrl?.trim() ? "" : FILM);
  const programs = content.programs.filter((one) => one.isActive !== false && !isGymnastics(one.sportType) && !isGymnastics(one.title)).slice(0, 6);
  const facilities = content.facilityHighlights.filter((one) => !isGymnastics(one.id) && !isGymnastics(one.name));
  const events = content.events.filter((one) => one.isActive !== false && new Date(one.endAt ?? one.date).getTime() > Date.now()).slice(0, 3);
  const news = (content.announcements ?? []).filter((one) => one.isActive !== false).slice(0, 6);
  // A file that is gone leaves the card with its words only.
  const [missing, setMissing] = useState<string[]>([]);
  const pictureOf = (url?: string) => (url && !missing.includes(url) ? url : undefined);
  const media = content.homeMedia ?? DEFAULT_HOME_MEDIA;

  return (
    <div ref={root} className="ih">
      <section ref={hero} id="home" className="ih-hero">
        <div className="ih-stage">
          <div ref={film} className="ih-film" aria-hidden="true">
            {video ? (
              <video key={video} muted loop playsInline preload="auto" poster="/hero-video-poster.jpg" className="absolute inset-0">
                {video === FILM ? <source src={FILM_WIDE} media="(min-width: 861px)" /> : null}
                <source src={video} />
              </video>
            ) : <Photo src={top.backgroundImageUrl!} alt="" sizes="100vw" className="object-cover" />}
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
        <div className="ih-contact-loop"><Ribbon calm /></div>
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
