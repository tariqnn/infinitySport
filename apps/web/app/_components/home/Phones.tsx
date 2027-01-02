"use client";

import { useRef, useState } from "react";
import { useLanguage } from "../LanguageProvider";
import { StoreLinks } from "./StoreLinks";
import { useProgress } from "./useProgress";
import { words } from "./words";

const SCREENS = ["home", "progress", "book", "month"];

/** Four real screens of the app on a wheel that turns with the page. */
export function Phones() {
  const { language } = useLanguage();
  const t = words(language);
  const section = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  useProgress(section, (p) => setStep(Math.min(3, Math.round(p * 3))));
  return (
    <section ref={section} id="app" className="ih-app" data-step={step}>
      <div className="ih-app-view">
        <div className="ih-app-words">
          <h2 className="ih-title">{t.appTitle}</h2>
          <ol>
            {t.appSteps.map(([name, text], i) => <li key={name} className={i === step ? "on" : ""}><b>{name}</b><p>{text}</p></li>)}
          </ol>
        </div>
        <div className="ih-wheel" aria-hidden="true">
          {SCREENS.map((screen, i) => (
            <div key={screen} className="ih-phone" style={{ "--i": i } as React.CSSProperties}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/home-app-${language}-${screen}.webp`} alt="" width={620} height={1343} />
            </div>
          ))}
        </div>
        <div className="ih-install">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/home-app-qr.png" alt={t.scan} width={140} height={140} />
          <b>{t.scan}</b>
          <p>{t.appLead}</p>
          <StoreLinks />
        </div>
      </div>
    </section>
  );
}
