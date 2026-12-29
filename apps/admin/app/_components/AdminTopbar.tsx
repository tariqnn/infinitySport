'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarCheck2, CalendarDays, ExternalLink, Home, Menu, Search } from 'lucide-react';
import clsx from 'clsx';
import { Brand } from './AdminSidebar';
import { isActive, WEBSITE } from './nav';

export function AdminTopbar({ onSearch }: { onSearch: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--border-muted)] bg-white px-4 sm:px-8">
      <div className="mr-auto lg:hidden"><Brand /></div>
      <button type="button" onClick={onSearch} aria-label="Search" className="icon-btn lg:hidden"><Search className="h-5 w-5" /></button>
      <button type="button" onClick={onSearch} className="mr-auto hidden h-10 w-full max-w-sm items-center gap-3 rounded-lg border border-[var(--border-muted)] bg-[#fafbfc] px-3.5 text-sm text-slate-500 hover:border-slate-300 lg:flex"><Search className="h-4 w-4" />Search pages and actions<kbd className="ml-auto rounded border border-[var(--border-muted)] bg-white px-1.5 py-0.5 text-[11px] font-semibold">Ctrl K</kbd></button>
      <a href={WEBSITE} target="_blank" rel="noreferrer" className="btn-secondary hidden lg:inline-flex">View website<ExternalLink className="h-4 w-4" /></a>
    </header>
  );
}

const TABS = [{ href: '/', label: 'Home', icon: Home }, { href: '/bookings', label: 'Bookings', icon: CalendarCheck2 }, { href: '/events', label: 'Events', icon: CalendarDays }];
export function PhoneTabs({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const tab = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold';
  return (
    <nav aria-label="Quick menu" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[var(--border-muted)] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {TABS.map(({ href, label, icon: Icon }) => { const active = isActive(pathname, href); return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={clsx(tab, active ? 'text-[var(--primary)]' : 'text-slate-600')}><Icon className="h-5 w-5" />{label}</Link>; })}
      <button type="button" onClick={onMenu} className={clsx(tab, 'text-slate-600')}><Menu className="h-5 w-5" />More</button>
    </nav>
  );
}
