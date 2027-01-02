"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { PHOTO, kindOf } from "./home/courtArt";
import { useLanguage } from "./LanguageProvider";
import { Photo } from "./Photo";
import { CourtArt } from "./site/CourtArt";
import { Page, PageHero } from "./site/PageHero";

interface Facility {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  specs?: string[];
}

const LONG = 260;

export function FacilitiesSection({ facilities }: { facilities: Facility[] }) {
  const { t, tr } = useLanguage();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Page again={facilities.length}>
      <PageHero title={tr("home_our_facilities")} lead={tr("home_facilities_desc")}>
        <Link href="/booking" className="ih-button">{t("Book a court", "احجز ملعبًا")}<ArrowRightIcon /></Link>
        <Link href="/contact" className="ih-button ih-button-line">{t("Book a campus tour", "احجز جولة في الأكاديمية")}</Link>
      </PageHero>
      {facilities.length ? (
        <div className="ip-courts">
          {facilities.map((facility) => {
            const photo = facility.imageUrl || PHOTO[kindOf(facility)];
            const long = facility.description.length > LONG, whole = !long || open === facility.id;
            return (
              <section key={facility.id} id={facility.id} className="ip-court ih-up">
                <div className="ip-court-art">
                  <CourtArt court={facility} />
                  {photo ? <div className="ip-court-photo"><Photo src={photo} alt={facility.name} sizes="(max-width: 860px) 40vw, 24vw" className="object-cover" /></div> : null}
                </div>
                <div>
                  <h2 dir="auto">{facility.name}</h2>
                  <p dir="auto">{whole ? facility.description : `${facility.description.slice(0, LONG)}…`}</p>
                  {long ? <button type="button" className="ip-more" aria-expanded={whole} onClick={() => setOpen(whole ? null : facility.id)}>{whole ? t("Read less", "عرض أقل") : t("Read more", "اقرأ المزيد")}</button> : null}
                  {whole && facility.specs?.length ? <ul>{facility.specs.map((spec) => <li key={spec} dir="auto">{spec}</li>)}</ul> : null}
                  {kindOf(facility) === "hall"
                    ? <Link href="/contact" className="ih-button ih-button-line">{t("Ask about this hall", "اسأل عن هذه القاعة")}<ArrowRightIcon /></Link>
                    : <Link href="/booking" className="ih-button ih-button-line">{t("Book this court", "احجز هذا الملعب")}<ArrowRightIcon /></Link>}
                </div>
              </section>
            );
          })}
        </div>
      ) : <div className="ip-night"><p className="ip-note">{t("No facilities available at the moment.", "لا توجد مرافق حاليًا.")}</p></div>}
    </Page>
  );
}
