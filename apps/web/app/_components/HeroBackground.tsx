"use client";

import { useEffect, useRef, useState } from "react";
import { heroPicture, videoSources } from "../../lib/media";
import { Photo } from "./Photo";

/** The picture shows at once. The video starts after the page has loaded and fades in, so it never holds the page back. */
export function HeroBackground({ image, video }: { image?: string; video: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!video) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = () => setSources(videoSources(video, window.innerWidth < 768));
    if (document.readyState === "complete") { start(); return; }
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, [video]);

  // Plays only while it is on screen.
  useEffect(() => {
    const element = player.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) element.play().catch(() => undefined);
      else element.pause();
    }, { threshold: 0.1 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [sources]);

  // Moves slower than the page. Written straight to the element, so scrolling redraws nothing else.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let waiting = 0;
    const move = () => {
      waiting ||= requestAnimationFrame(() => {
        waiting = 0;
        if (frame.current && window.scrollY < window.innerHeight * 1.5) frame.current.style.transform = `translateY(${window.scrollY * 0.09}px)`;
      });
    };
    window.addEventListener("scroll", move, { passive: true });
    return () => { window.removeEventListener("scroll", move); cancelAnimationFrame(waiting); };
  }, []);

  return (
    <div ref={frame} className="absolute inset-0 z-0 bg-slate-900" style={{ willChange: "transform" }}>
      <Photo src={heroPicture(image, video)} alt="" priority sizes="100vw" className="object-cover" />
      {sources.length > 0 && (
        <video ref={player} key={sources[0]} muted loop playsInline autoPlay preload="auto" aria-hidden="true" onPlaying={() => setPlaying(true)} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${playing ? "opacity-100" : "opacity-0"}`}>
          {sources.map((source) => <source key={source} src={source} />)}
        </video>
      )}
      {/* Keeps the white text readable over any picture or video. */}
      <div className="absolute inset-0 bg-black/45" />
    </div>
  );
}
