"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { Photo } from "../Photo";
import { useProgress } from "./useProgress";

type Facility = { id: string; name: string; description?: string; mediaUrl?: string };
type Kind = "full" | "half" | "hall" | "padel" | "volley";

const kindOf = (one: Facility): Kind => {
  const name = `${one.id} ${one.name}`.toLowerCase();
  return name.includes("3x3") ? "half" : name.includes("padel") ? "padel" : name.includes("volley") ? "volley" : name.includes("5x5") || name.includes("basket") ? "full" : "hall";
};
const PHOTO: Partial<Record<Kind, string>> = { full: "/home-app-court-5x5.webp", half: "/home-app-court-3x3.webp", padel: "/home-app-court-padel.webp", volley: "/home-app-court-volleyball.webp" };

/** The real markings of each floor, 1000 by 560. */
const LINES: Record<Kind, string[]> = {
  full: ["M20 20H980V540H20Z", "M500 20V540", "M435 280a65 65 0 1 0 130 0a65 65 0 1 0-130 0", "M20 195H215V365H20", "M215 215a65 65 0 0 1 0 130", "M20 50H125A245 245 0 0 1 125 510H20", "M980 195H785V365H980", "M785 215a65 65 0 0 0 0 130", "M980 50H875A245 245 0 0 0 875 510H980", "M62 280a14 14 0 1 0 28 0a14 14 0 1 0-28 0", "M910 280a14 14 0 1 0 28 0a14 14 0 1 0-28 0"],
  half: ["M180 20H820V540H180Z", "M400 20V250H600V20", "M420 250a80 80 0 0 0 160 0", "M225 20V130A290 290 0 0 0 775 130V20", "M450 20V60A50 50 0 0 0 550 60V20", "M484 72a16 16 0 1 0 32 0a16 16 0 1 0-32 0"],
  hall: ["M120 20H880V540H120Z", "M120 150H880M120 280H880M120 410H880", "M310 20V540M500 20V540M690 20V540"],
  padel: ["M110 60H890V500H110Z", "M500 30V530", "M270 60V500M730 60V500", "M270 280H730", "M95 45H905V515H95Z"],
  volley: ["M110 70H890V490H110Z", "M500 40V520", "M370 70V490M630 70V490", "M110 70H60M110 490H60M890 70H940M890 490H940"],
};

export function Courts({ facilities, title, book, partner }: { facilities: Facility[]; title: string; book: string; partner: string }) {
  const section = useRef<HTMLElement>(null);
  const [now, setNow] = useState(0);
  const count = facilities.length;
  useProgress(section, (p) => setNow(Math.min(count - 1, Math.floor(p * count * 0.999))));
  if (!count) return null;
  const go = (i: number) => {
    const box = section.current!;
    window.scrollTo({ top: box.offsetTop + ((i + 0.4) / count) * (box.offsetHeight - window.innerHeight), behavior: "smooth" });
  };
  return (
    <section ref={section} id="facilities" className="ih-courts" data-kind={kindOf(facilities[now])} style={{ "--n": count } as React.CSSProperties}>
      <div className="ih-courts-view">
        <div className="ih-floor" aria-hidden="true">
          {facilities.map((one, i) => (
            <svg key={one.id} viewBox="0 0 1000 560" className={i === now ? "on" : i < now ? "past" : ""}>
              <rect x="0" y="0" width="1000" height="560" className="ih-wood" />
              {LINES[kindOf(one)].map((d, k) => <path key={d} d={d} pathLength={1} style={{ transitionDelay: i === now ? `${0.1 + k * 0.05}s` : "0s" }} />)}
            </svg>
          ))}
        </div>
        <h2 className="ih-title">{title}</h2>
        <ol>
          {facilities.map((one, i) => <li key={one.id} className={i === now ? "on" : ""}><button type="button" onClick={() => go(i)} aria-pressed={i === now}>{one.name}</button></li>)}
        </ol>
        <div className="ih-court-cards">
          {facilities.map((one, i) => {
            const picture = one.mediaUrl || PHOTO[kindOf(one)];
            return (
              <div key={one.id} data-photo={Boolean(picture)} className={i === now ? "on" : i < now ? "past" : ""} aria-hidden={i !== now}>
                {picture ? <Photo src={picture} alt={one.name} sizes="(max-width: 768px) 60vw, 360px" className="object-cover" /> : null}
                <p dir="auto">{one.description}{partner && kindOf(one) === "volley" ? <b>{partner}</b> : null}</p>
              </div>
            );
          })}
        </div>
        <Link href="/booking" className="ih-button">{book}<ArrowRightIcon /></Link>
      </div>
    </section>
  );
}
