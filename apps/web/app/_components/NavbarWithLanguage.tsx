"use client";
import Link from "next/link";
import Image from "next/image";
import { LanguageToggle } from "./LanguageToggle";
import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useEffect, useState } from "react";
import { useLanguage } from "./LanguageProvider";

const navLinks = [
  { key: "nav_home", href: "/" },
  { key: "nav_facilities", href: "/facilities" },
  { key: "nav_coaches", href: "/coaches" },
  { key: "nav_programs", href: "/sports" },
  { key: "nav_events", href: "/events" },
  { key: "nav_booking", href: "/booking" }
] as const;

export function NavbarWithLanguage() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const { tr } = useLanguage();
  const router = useRouter();

  // On phones the menu is closed, so its links would never load ahead by themselves. One page at a time, after this page is done.
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData) return;
    const pages = [...navLinks.map((link) => link.href), "/contact"].filter((href) => href !== window.location.pathname);
    let timer = 0;
    const next = () => {
      const page = pages.shift();
      if (!page) return;
      router.prefetch(page, { kind: PrefetchKind.FULL });
      timer = window.setTimeout(next, 200);
    };
    const start = () => { timer = window.setTimeout(next, 300); };
    if (document.readyState === "complete") start(); else window.addEventListener("load", start, { once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("load", start); };
  }, [router]);

  // Clear over the opening, solid once the page moves on. The home page has a long opening.
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const read = () => setSolid(window.scrollY > (pathname === "/" ? window.innerHeight * 2.1 : 40));
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [pathname]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const links = navLinks.map((link) => (
    <Link key={link.key} href={link.href} prefetch aria-current={isActive(link.href) ? "page" : undefined} onClick={() => setIsOpen(false)}>{tr(link.key)}</Link>
  ));

  return (
    <header className={`site-nav ${solid || isOpen ? "site-nav-solid" : ""}`}>
      <div className="site-nav-row">
        <Link href="/" aria-label="Infinity Sport Home" onClick={() => setIsOpen(false)}>
          <Image src="/infinity-logo-white.png" alt="Infinity Sport Logo" width={404} height={220} sizes="120px" priority />
        </Link>
        <nav>{links}</nav>
        <div className="site-nav-end">
          <LanguageToggle />
          <Link href="/contact" prefetch>{tr("nav_join")}</Link>
        </div>
        <button type="button" onClick={() => setIsOpen((open) => !open)} aria-label="Menu / القائمة" aria-expanded={isOpen}>
          {isOpen ? <XMarkIcon /> : <Bars3Icon />}
        </button>
      </div>
      {isOpen ? (
        <div className="site-nav-sheet">
          <nav>{links}</nav>
          <LanguageToggle />
          <Link href="/contact" className="site-nav-join" onClick={() => setIsOpen(false)}>{tr("nav_join")}</Link>
        </div>
      ) : null}
    </header>
  );
}
