"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, SpeakerWaveIcon, SpeakerXMarkIcon } from "@heroicons/react/24/solid";
import type { HomeMediaItem, LandingAnnouncement } from "@infinity/types";
import { isVideo, videoSources, videoStill } from "../../lib/media";
import { tr } from "../../lib/translations";
import { useLanguage } from "./LanguageProvider";
import { Photo } from "./Photo";

/** A silent video that plays only while it is on screen. The button turns the sound on. */
export function Clip({ src, label, className = "object-cover" }: { src: string; label: string; className?: string }) {
  const { language } = useLanguage();
  const player = useRef<HTMLVideoElement>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) { element.pause(); return; }
      setSources((now) => (now.length ? now : videoSources(src, window.innerWidth < 768)));
      if (!still) element.play().catch(() => undefined);
    }, { threshold: 0.25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [src]);

  useEffect(() => { if (sources.length) { player.current?.load(); player.current?.play().catch(() => undefined); } }, [sources]);

  return (
    <>
      <video ref={player} muted={muted} loop playsInline preload="none" poster={videoStill(src)} aria-label={label} className={`absolute inset-0 h-full w-full ${className}`}>
        {sources.map((source) => <source key={source} src={source} />)}
      </video>
      <button type="button" onClick={(event) => { event.preventDefault(); setMuted((now) => !now); player.current?.play().catch(() => undefined); }} aria-label={tr(language, muted ? "media_sound_on" : "media_sound_off")} className="absolute end-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/75">
        {muted ? <SpeakerXMarkIcon className="h-5 w-5" /> : <SpeakerWaveIcon className="h-5 w-5" />}
      </button>
    </>
  );
}

/** News with its picture or video. Each card opens its own page. */
export function NewsSection({ items: all }: { items: LandingAnnouncement[] }) {
  const { language } = useLanguage();
  const [missing, setMissing] = useState<string[]>([]);
  if (!all.length) return null;
  // A file that is gone leaves the card with its words only.
  const items = all.map((item) => (item.imageUrl && missing.includes(item.imageUrl) ? { ...item, imageUrl: undefined } : item));
  return (
    <section id="news" className="bg-white py-12 sm:py-16 md:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-black leading-tight text-brand-black sm:text-4xl md:text-5xl">{tr(language, "home_news")}</h2>
        <ul className={`mt-8 grid gap-6 sm:mt-10 ${items.length > 1 ? "md:grid-cols-2" : ""} ${items.length > 2 ? "lg:grid-cols-3" : ""}`}>
          {items.map((item) => (
            <li key={item.id} className={`${item.imageUrl ? "" : "self-start "}flex flex-col overflow-hidden rounded-2xl bg-[#003DA5] text-white shadow-[0_8px_32px_rgba(0,0,0,0.12)]`}>
              {item.imageUrl ? (
                <div className={`relative w-full bg-slate-900 ${items.length === 1 ? "aspect-[4/5] sm:aspect-video" : "aspect-[4/5]"}`}>
                  {isVideo(item.imageUrl) ? <Clip src={item.imageUrl} label={item.title} /> : <Photo src={item.imageUrl} alt={item.title} sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 420px" className="object-cover" onError={() => setMissing((now) => [...now, item.imageUrl!])} />}
                </div>
              ) : null}
              <Link href={`/news/${encodeURIComponent(item.id)}`} className="group flex flex-1 flex-col p-6 sm:p-7">
                <h3 dir="auto" className="text-2xl font-black leading-snug">{item.title}</h3>
                <p dir="auto" className="mt-3 line-clamp-3 whitespace-pre-line text-base leading-relaxed text-white/90">{item.message}</p>
                <span className="mt-auto inline-flex items-center gap-2 pt-6 text-base font-bold">{tr(language, "home_news_more")}<ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" /></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The picture or video at the side of one piece of news. */
export function NewsPicture({ src, title }: { src: string; title: string }) {
  const [missing, setMissing] = useState(false);
  if (missing) return null;
  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[520px] overflow-hidden rounded-2xl bg-slate-900">
      {isVideo(src) ? <Clip src={src} label={title} className="object-contain" /> : <Photo src={src} alt={title} priority sizes="(max-width: 1024px) 100vw, 520px" className="object-contain" onError={() => setMissing(true)} />}
    </div>
  );
}

/** Photos and videos chosen in the admin, in one row that slides. */
export function MediaStrip({ items }: { items: HomeMediaItem[] }) {
  const { language } = useLanguage();
  const row = useRef<HTMLUListElement>(null);
  if (!items.length) return null;
  const slide = (way: 1 | -1) => {
    const element = row.current;
    if (!element) return;
    element.scrollBy({ left: way * (language === "ar" ? -1 : 1) * element.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <section id="gallery" className="overflow-hidden bg-gray-50 py-12 sm:py-16 md:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-6">
          <h2 className="text-3xl font-black leading-tight text-brand-black sm:text-4xl md:text-5xl">{tr(language, "home_gallery")}</h2>
          <div className="hidden gap-2 sm:flex">
            <button type="button" onClick={() => slide(-1)} aria-label={tr(language, "media_previous")} className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#003DA5] text-white hover:bg-[#002f80]"><ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" /></button>
            <button type="button" onClick={() => slide(1)} aria-label={tr(language, "media_next")} className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#003DA5] text-white hover:bg-[#002f80]"><ChevronRightIcon className="h-5 w-5 rtl:rotate-180" /></button>
          </div>
        </div>
        <ul ref={row} tabIndex={0} aria-label={tr(language, "home_gallery")} className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-4 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:gap-6 sm:px-0 [&::-webkit-scrollbar]:hidden">
          {items.map((item, index) => (
            <li key={`${item.url}-${index}`} className="relative aspect-[3/4] w-[78vw] max-w-[360px] flex-none snap-start overflow-hidden rounded-2xl bg-slate-200 sm:w-[340px]">
              {isVideo(item.url) ? <Clip src={item.url} label={item.title || "Infinity Sports"} /> : <Photo src={item.url} alt={item.title || "Infinity Sports"} sizes="(max-width: 640px) 78vw, 360px" className="object-cover" />}
              {item.showTitle && item.title ? <p dir="auto" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 pt-16 text-lg font-bold text-white">{item.title}</p> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
