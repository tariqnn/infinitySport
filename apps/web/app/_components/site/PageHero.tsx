"use client";

import { useRef, type ReactNode } from "react";
import { Ribbon } from "../home/Ribbon";
import { useReveal } from "../home/useProgress";

/** The night band every page opens with. children are its buttons. */
export function PageHero({ title, lead, children, picture, small = false }: { title: ReactNode; lead?: ReactNode; children?: ReactNode; picture?: ReactNode; small?: boolean }) {
  return (
    <section className={`ip-hero ${small ? "ip-hero-small" : ""} ${picture ? "ip-hero-picture" : ""}`}>
      <div className="ip-hero-loop"><Ribbon calm /></div>
      <div className="ip-hero-words">
        <h1 className="ih-title"><span dir="auto">{title}</span></h1>
        {lead ? <div className="ip-lead" dir="auto">{lead}</div> : null}
        {children ? <div className="ih-actions">{children}</div> : null}
      </div>
      {picture ? <div className="ip-hero-photo">{picture}</div> : null}
    </section>
  );
}

/** Wraps a page and lets its parts rise into view. again changes when new items arrive. */
export function Page({ children, again }: { children: ReactNode; again?: unknown }) {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, again);
  return <div ref={root} className="ih ip">{children}</div>;
}
