"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ChartBarIcon,
  UserGroupIcon,
  UsersIcon,
  CalendarIcon,
  CreditCardIcon,
  BanknotesIcon,
  ClipboardDocumentListIcon,
  MapIcon,
  InboxStackIcon,
  GiftTopIcon,
  TrophyIcon,
  SunIcon,
  KeyIcon,
  BellAlertIcon,
  InboxArrowDownIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { prefetchPortalRouteData } from "../../lib/portalApi";

const NAV_SECTIONS = [
  {
    label: "Core",
    items: [
      { label: "Dashboard", href: "/", icon: ChartBarIcon },
      { label: "Coaches", href: "/coaches", icon: UserGroupIcon },
      { label: "Bookings", href: "/bookings", icon: CalendarIcon },
      { label: "Registrations", href: "/registrations", icon: ClipboardDocumentListIcon },
      { label: "Summer Camp", href: "/summer-camp-registrations", icon: SunIcon },
      { label: "Teams", href: "/teams", icon: UsersIcon },
      { label: "3x3 Teams", href: "/event-teams", icon: TrophyIcon },
      { label: "Competitions", href: "/competitions", icon: TrophyIcon },
      { label: "Guest Accounts", href: "/guests", icon: UserGroupIcon },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Classes", href: "/classes", icon: MapIcon },
      { label: "Shop", href: "/shop", icon: GiftTopIcon },
      { label: "Inventory", href: "/inventory", icon: InboxStackIcon },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Financials", href: "/financials", icon: CreditCardIcon },
      { label: "Salaries", href: "/salaries", icon: BanknotesIcon },
    ],
  },
  {
    label: "Management",
    items: [
      { label: "Members", href: "/members", icon: UserGroupIcon },
      { label: "Family Requests", href: "/family-requests", icon: InboxArrowDownIcon },
      { label: "Notifications", href: "/notifications", icon: BellAlertIcon },
      { label: "Staff Tasks", href: "/staff", icon: ClipboardDocumentListIcon },
      { label: "Users & Access", href: "/users", icon: KeyIcon },
    ],
  },
] as const;

export function PortalSidebar({
  variant = "desktop",
  onNavigate,
}: {
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isDesktop = variant === "desktop";
  const [collapsed, setCollapsed] = useState(false);
  const navHrefs = useMemo(
    () => NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.href)),
    [],
  );

  const prefetchItem = useCallback(
    (href: string) => {
      router.prefetch(href);
      void prefetchPortalRouteData(href);
    },
    [router],
  );

  useEffect(() => {
    const timeouts: number[] = [];
    const bootstrap = window.setTimeout(() => {
      navHrefs
        .filter((href) => href !== pathname)
        .forEach((href, index) => {
          const timer = window.setTimeout(() => prefetchItem(href), 120 * index);
          timeouts.push(timer);
        });
    }, 150);

    return () => {
      window.clearTimeout(bootstrap);
      timeouts.forEach((timer) => window.clearTimeout(timer));
    };
  }, [navHrefs, pathname, prefetchItem]);

  return (
    <aside
      className={clsx(
        "portal-sidebar shrink-0 flex-col text-slate-100",
        isDesktop && (collapsed ? "w-[68px]" : "w-[232px]"),
        !isDesktop && "w-[272px]",
        isDesktop ? "hidden md:flex" : "flex"
      )}
    >
      <div className={clsx("portal-brand flex h-[68px] items-center gap-3 px-4", collapsed && isDesktop && "justify-center px-2")}>
        <Image src="/infinity-logo.png" alt="Infinity Sports" width={154} height={103} priority className={clsx("h-11 w-auto object-contain", collapsed && isDesktop ? "max-w-[46px]" : "max-w-[154px]")} />
        {!collapsed || !isDesktop ? <span className="portal-brand-mark">PORTAL</span> : null}
        {isDesktop ? (
          <button type="button" className="portal-collapse-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={collapsed} onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? <ChevronDoubleRightIcon className="h-4 w-4" /> : <ChevronDoubleLeftIcon className="h-4 w-4" />}
          </button>
        ) : null}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-4 py-6">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} className="space-y-1.5">
            <p className={clsx("px-3 pb-1.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-400", collapsed && isDesktop && "sr-only")}>
              {section.label}
            </p>
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  onClick={() => onNavigate?.()}
                  onMouseEnter={() => prefetchItem(item.href)}
                  onFocus={() => prefetchItem(item.href)}
                  title={collapsed && isDesktop ? item.label : undefined}
                  className={clsx(
                    "group flex items-center gap-3 rounded-xl py-2.5 text-sm font-semibold transition",
                    collapsed && isDesktop ? "justify-center px-2" : "px-3",
                    active
                      ? "bg-[rgba(37,200,192,.16)] text-white shadow-[0_8px_18px_rgba(37,200,192,0.12)]"
                      : "text-slate-200 hover:bg-ui-surface/10 hover:text-white"
                  )}
                >
                  <Icon className={clsx("h-5 w-5 shrink-0", active ? "text-white" : "text-slate-300 group-hover:text-white")} />
                  {!collapsed || !isDesktop ? <span>{item.label}</span> : <span className="sr-only">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="portal-profile-wrap p-4">
        <div className="portal-profile flex items-center gap-3 rounded-2xl px-4 py-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a426f] text-sm font-bold text-white">
            IS
          </div>
          {!collapsed || !isDesktop ? <div className="min-w-0">
            <p className="truncate text-base font-semibold text-white">Infinity Sports</p>
            <p className="text-sm text-slate-300">Staff workspace</p>
          </div> : null}
        </div>
      </div>
    </aside>
  );
}
