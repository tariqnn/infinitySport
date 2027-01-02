"use client";
import { useRouter } from "next/navigation";
import { useLanguage } from "./LanguageProvider";

export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();
  const router = useRouter();
  // Some words are written on the server, so it must write them again.
  const choose = (next: "en" | "ar") => { if (next === language) return; setLanguage(next); router.refresh(); };
  return (
    <div className="site-language" role="group" aria-label="Language / اللغة">
      <button type="button" lang="en" aria-pressed={language === "en"} onClick={() => choose("en")}>EN</button>
      <button type="button" lang="ar" aria-label="العربية" aria-pressed={language === "ar"} onClick={() => choose("ar")}>ع</button>
    </div>
  );
}
