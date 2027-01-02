"use client";

import { useCallback, useMemo, useState } from "react";
import { useLanguage } from "./LanguageProvider";
import { Photo } from "./Photo";
import { Page, PageHero } from "./site/PageHero";

export interface CoachCard {
  id: string;
  sport: string;
  name: string;
  description: string;
  quote?: string;
  achievements?: string[];
  imageUrl: string;
  isActive?: boolean;
}

interface CoachesSectionProps {
  coaches: CoachCard[];
}

const SPORT_AR: Record<string, string> = { all: "الكل", basketball: "كرة السلة", volleyball: "كرة الطائرة", padel: "البادل", boxing: "الملاكمة" };

function academyBySport(sport: string): string | null {
  const normalized = sport.trim().toLowerCase();
  if (normalized === "basketball") return "Infinity Sports Basketball Academy";
  return null;
}

function normalizeImageUrl(input: string): string {
  const raw = (input || "").trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("/")) return raw;
  const normalized = raw.replace(/\\/g, "/");
  const filename = normalized.split("/").filter(Boolean).pop();
  return filename ? `/${filename}` : "";
}

export function CoachesSection({ coaches }: CoachesSectionProps) {
  const { t } = useLanguage();
  const sportName = (sport: string) => t(sport, SPORT_AR[sport.trim().toLowerCase()] ?? sport);
  const [selectedSport, setSelectedSport] = useState<string>("All");
  const [expandedCoach, setExpandedCoach] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const visibleCoaches = useMemo(
    () => coaches.filter((coach) => coach.isActive !== false),
    [coaches]
  );

  const sports = useMemo(
    () => ["All", ...Array.from(new Set(visibleCoaches.map((coach) => coach.sport.trim()).filter(Boolean)))],
    [visibleCoaches]
  );

  const filteredCoaches = useMemo(() => {
    if (selectedSport === "All") return visibleCoaches;
    return visibleCoaches.filter((coach) => coach.sport === selectedSport);
  }, [selectedSport, visibleCoaches]);

  const toggleCoach = useCallback((coachId: string) => {
    setExpandedCoach((prev) => (prev === coachId ? null : coachId));
  }, []);

  return (
    <Page again={`${selectedSport}${visibleCoaches.length}`}>
      <PageHero
        title={t("Our coaching team", "فريق المدربين")}
        lead={t("Our coaching team consists of experienced professionals who are passionate about developing young athletes across multiple sports disciplines.", "يضم فريقنا مدربين محترفين من أصحاب الخبرة، شغوفين بتطوير اللاعبين الصغار في عدة رياضات.")}
      >
        {sports.length > 2 ? (
          <div className="ip-chips">
            {sports.map((sport) => <button key={sport} type="button" aria-pressed={selectedSport === sport} onClick={() => { setSelectedSport(sport); setExpandedCoach(null); }}>{sportName(sport)}</button>)}
          </div>
        ) : null}
      </PageHero>
      <div className="ip-paper">
        {filteredCoaches.length ? (
          <div className="ip-coaches" data-many={filteredCoaches.length > 3}>
            {filteredCoaches.map((coach) => {
              const long = coach.description.length > 320, whole = !long || expandedCoach === coach.id;
              const photo = normalizeImageUrl(coach.imageUrl);
              return (
                <article key={coach.id} className="ip-coach ih-up">
                  <div className="ip-coach-photo">
                    {photo && !brokenImages[coach.id]
                      ? <Photo src={photo} alt={coach.name} sizes="(max-width: 860px) 90vw, 40vw" className="object-cover object-top" onError={() => setBrokenImages((prev) => ({ ...prev, [coach.id]: true }))} />
                      : <b aria-hidden="true">{coach.name.replace(/^coach\s+/i, "").charAt(0)}</b>}
                  </div>
                  <div>
                    <h2 dir="auto">{coach.name}</h2>
                    <p className="ip-coach-sport">{academyBySport(coach.sport) ?? sportName(coach.sport)}</p>
                    <p className="ip-coach-about" dir="auto">{whole ? coach.description : `${coach.description.slice(0, 320)}…`}</p>
                    {long ? <button type="button" className="ip-more" aria-expanded={whole} onClick={() => toggleCoach(coach.id)}>{whole ? t("Read less", "عرض أقل") : t("Read more", "اقرأ المزيد")}</button> : null}
                    {coach.achievements?.length ? <ul>{coach.achievements.map((one) => <li key={one} dir="auto">{one}</li>)}</ul> : null}
                    {coach.quote ? <blockquote dir="auto">{coach.quote}</blockquote> : null}
                  </div>
                </article>
              );
            })}
          </div>
        ) : <p className="ip-note">{t("No coaches found yet.", "لا يوجد مدربون بعد.")}</p>}
      </div>
    </Page>
  );
}
