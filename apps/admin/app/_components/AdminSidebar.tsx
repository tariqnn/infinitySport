'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { ExternalLink, LogOut } from 'lucide-react';
import clsx from 'clsx';
import { prefetchAdminRouteData } from '../../lib/apiClient';
import { isActive, NAV, WEBSITE } from './nav';

export function useSignOut() {
  const router = useRouter();
  return async () => { await fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' }).catch(() => undefined); router.replace('/login'); router.refresh(); };
}

export function Brand() {
  return <Link href="/" className="flex items-center gap-1 rounded-xl"><Image src="/infinity-logo.png" alt="" width={60} height={40} className="-my-3 -ml-3 h-16 w-20 shrink-0 object-contain" /><span className="leading-tight"><span className="block font-display text-[15px] font-bold">Infinity Sports</span><span className="block text-xs text-[var(--text-muted)]">Admin</span></span></Link>;
}

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname(); const signOut = useSignOut();
  const row = 'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors max-lg:min-h-12 max-lg:text-base';
  return (
    <>
      <nav aria-label="Main menu" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV.map((group) => (
          <div key={group.label ?? 'home'}>
            {group.label && <p className="mb-1 px-3 text-xs font-semibold text-slate-500">{group.label}</p>}
            <ul className="space-y-0.5">
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return <li key={href}><Link href={href} prefetch aria-current={active ? 'page' : undefined} onClick={onNavigate} onMouseEnter={() => void prefetchAdminRouteData(href)} className={clsx(row, active ? 'bg-[var(--primary-light)] font-semibold text-[var(--primary)]' : 'text-slate-700 hover:bg-slate-200/50 hover:text-slate-950')}><Icon className={clsx('h-[18px] w-[18px] shrink-0', !active && 'text-slate-500')} />{label}</Link></li>;
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-[var(--border-muted)] p-3">
        <a href={WEBSITE} target="_blank" rel="noreferrer" className={clsx(row, 'text-slate-700 hover:bg-slate-200/50')}><ExternalLink className="h-[18px] w-[18px] text-slate-500" />View website</a>
        <button type="button" onClick={signOut} className={clsx(row, 'text-slate-700 hover:bg-slate-200/50')}><LogOut className="h-[18px] w-[18px] text-slate-500" />Sign out</button>
      </div>
    </>
  );
}

export function AdminSidebar() {
  const pathname = usePathname(); const router = useRouter();
  // Pages open at once because they load quietly after the first one.
  useEffect(() => {
    const timers = NAV.flatMap((group) => group.items).filter((item) => item.href !== pathname).map((item, index) => window.setTimeout(() => { router.prefetch(item.href); void prefetchAdminRouteData(item.href); }, 400 + 150 * index));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-[var(--border-muted)] bg-[#fafbfc] lg:flex"><div className="flex h-16 shrink-0 items-center px-5"><Brand /></div><NavLinks /></aside>;
}
