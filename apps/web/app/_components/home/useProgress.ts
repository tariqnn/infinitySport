"use client";

import { useEffect, type RefObject } from "react";

/** How far a tall section has been scrolled, from 0 to 1, as --p on the section. */
export function useProgress(section: RefObject<HTMLElement | null>, onChange?: (p: number) => void) {
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    let frame = 0, last = -1;
    const read = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const way = box.height - window.innerHeight;
      const p = way > 0 ? Math.min(1, Math.max(0, -box.top / way)) : 0;
      if (Math.abs(p - last) < 0.0002) return;
      last = p;
      element.style.setProperty("--p", p.toFixed(4));
      onChange?.(p);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Adds "in" once something comes into view. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const items = root.current?.querySelectorAll(".ih-up");
    if (!items) return;
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("in"); watch.unobserve(entry.target); }
    }), { threshold: 0.2 });
    items.forEach((item) => watch.observe(item));
    return () => watch.disconnect();
  }, [root]);
}
