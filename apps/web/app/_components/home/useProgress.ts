"use client";

import { useEffect, type RefObject } from "react";

/** The pieces whose place follows the scroll. --p is not inherited, so a turn of the wheel restyles only these. */
const MOVERS = ".ih-word,.ih-lead,.ih-film,.ih-film p,.ih-track,.ih-track li,.ih-bar i,.ih-floor svg,.ih-phone";

type Mover = { top: number; way: number; now: number; measure: () => void; put: (p: number) => void };
const movers = new Set<Mover>();
let frame = 0, before = 0;

/** One loop for every section: read the page once, then write. */
function glide(time: number) {
  const y = window.scrollY, passed = before ? Math.min(50, time - before) : 16;
  let busy = false;
  before = time;
  for (const one of movers) {
    const to = one.way > 0 ? Math.min(1, Math.max(0, (y - one.top) / one.way)) : 0;
    if (to === one.now) continue;
    if (Math.abs(to - one.now) < 0.0004) { one.put(to); continue; }
    one.put(one.now + (to - one.now) * (1 - Math.exp(-passed / 85)));
    busy = true;
  }
  if (busy) frame = requestAnimationFrame(glide);
  else frame = before = 0;
}
const ask = () => { if (!frame) frame = requestAnimationFrame(glide); };
const measure = () => { movers.forEach((one) => one.measure()); ask(); };

/** How far a tall section has been scrolled, from 0 to 1, as --p on its moving pieces. It glides to its place instead of jumping with each turn of the wheel. */
export function useProgress(section: RefObject<HTMLElement | null>, onChange?: (p: number) => void) {
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const pieces = element.querySelectorAll<HTMLElement | SVGElement>(MOVERS);
    const mover: Mover = {
      top: 0, way: 0, now: -1,
      measure() { const box = element.getBoundingClientRect(); this.top = box.top + window.scrollY; this.way = box.height - window.innerHeight; },
      put(p) {
        this.now = p;
        const text = p.toFixed(5);
        pieces.forEach((piece) => piece.style.setProperty("--p", text));
        onChange?.(p);
      },
    };
    mover.measure();
    mover.put(mover.way > 0 ? Math.min(1, Math.max(0, (window.scrollY - mover.top) / mover.way)) : 0);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const jump = () => { mover.measure(); mover.put(mover.way > 0 ? Math.min(1, Math.max(0, (window.scrollY - mover.top) / mover.way)) : 0); };
      window.addEventListener("scroll", jump, { passive: true });
      return () => window.removeEventListener("scroll", jump);
    }
    movers.add(mover);
    if (movers.size === 1) { window.addEventListener("scroll", ask, { passive: true }); window.addEventListener("resize", measure); }
    // Pictures and words that arrive later can push a section down.
    const size = new ResizeObserver(measure);
    size.observe(document.body);
    return () => {
      size.disconnect();
      movers.delete(mover);
      if (!movers.size) { cancelAnimationFrame(frame); frame = before = 0; window.removeEventListener("scroll", ask); window.removeEventListener("resize", measure); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Adds "in" once something comes into view. again lists what brings new items onto the page. */
export function useReveal(root: RefObject<HTMLElement | null>, again?: unknown) {
  useEffect(() => {
    const items = root.current?.querySelectorAll(".ih-up:not(.in)");
    if (!items) return;
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("in"); watch.unobserve(entry.target); }
    }), { threshold: 0.08 });
    items.forEach((item) => watch.observe(item));
    return () => watch.disconnect();
  }, [root, again]);
}
