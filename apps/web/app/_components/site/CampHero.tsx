"use client";

import Link from "next/link";
import { useLanguage } from "../LanguageProvider";
import { Photo } from "../Photo";
import { PageHero } from "./PageHero";

/** The opening of a registration page for a camp or a competition. */
export function CampHero({ title, lead, location, imageUrl }: { title: string; lead?: string; location: string; imageUrl: string }) {
  const { t } = useLanguage();
  return (
    <PageHero
      small
      title={title}
      lead={<>{lead ? <p>{lead}</p> : null}<p>{location}</p></>}
      picture={<Photo src={imageUrl} alt="" fallback="/events.jpeg" priority sizes="(max-width: 860px) 100vw, 45vw" className="object-cover" />}
    >
      <Link href="/events" className="ih-button ih-button-line">{t("All events", "كل الفعاليات")}</Link>
    </PageHero>
  );
}
