"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { Photo } from "../Photo";
import { LINES, PHOTO, kindOf } from "./courtArt";
import { useProgress } from "./useProgress";

type Facility = { id: string; name: string; description?: string; mediaUrl?: string };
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
            <svg key={one.id} data-kind={kindOf(one)} viewBox="0 0 1000 560" className={i === now ? "on" : i < now ? "past" : ""}>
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
