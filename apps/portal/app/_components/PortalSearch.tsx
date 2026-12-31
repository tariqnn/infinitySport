'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';

const PAGES = [
  ['Dashboard', '/', 'home'], ['Coaches', '/coaches', ''], ['Bookings', '/bookings', 'courts reservations calendar'], ['Registrations', '/registrations', 'players packages videos'],
  ['Summer Camp', '/summer-camp-registrations', ''], ['Teams', '/teams', 'squad players coach'], ['3x3 Teams', '/event-teams', 'events'], ['Competitions', '/competitions', 'events'], ['Guest Accounts', '/guests', 'points'],
  ['Classes', '/classes', ''], ['Shop', '/shop', 'rewards'], ['Family Requests', '/family-requests', 'renewals renew rewards points hand over absent'], ['Inventory', '/inventory', 'stock equipment'], ['Financials', '/financials', 'invoices cash budget money'],
  ['Salaries', '/salaries', 'payroll'], ['Members', '/members', ''], ['Staff Tasks', '/staff', ''], ['Users & Access', '/users', 'logins passwords'],
] as const;
type Row = { id: string; customerName: string; packageName: string; status: string };

export function PortalSearch() {
  const [text, setText] = useState(''); const [rows, setRows] = useState<Row[]>([]); const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const listId = useId(); const pathname = usePathname(); const term = text.trim().toLowerCase();
  useEffect(() => { setText(''); }, [pathname]);
  useEffect(() => {
    setRows([]);
    if (term.length < 2) { setState('idle'); return; }
    const controller = new AbortController(); setState('loading');
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/portal/assistant-search?q=${encodeURIComponent(term)}`, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        setRows((await response.json()).registrations); setState('idle');
      } catch { if (!controller.signal.aborted) setState('error'); }
    }, 250);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [term]);
  const pages = term ? PAGES.filter(([label, , words]) => `${label} ${words}`.toLowerCase().includes(term)).slice(0, 5) : [];
  const item = 'block rounded-lg px-3 py-2.5 text-sm text-ui-textPrimary hover:bg-white/10 focus:bg-white/10 focus:outline-none';
  return (
    <div className="portal-search relative hidden max-w-[520px] flex-1 md:block" onKeyDown={event => { if (event.key === 'Escape') setText(''); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setText(''); }}>
      <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ui-textMuted" />
      <input value={text} onChange={event => setText(event.target.value)} maxLength={100} aria-label="Search pages and players" aria-controls={listId} autoComplete="off" placeholder="Search a page or a player" className="h-12 w-full rounded-2xl border pl-12 pr-5 text-base text-ui-textPrimary placeholder:text-ui-textMuted focus:border-brand-primaryBlue/30 focus:outline-none" />
      {term && <div id={listId} aria-live="polite" className="absolute inset-x-0 top-[calc(100%+8px)] z-50 max-h-[60vh] overflow-y-auto rounded-2xl border border-ui-border bg-[#0f1826] p-2 shadow-2xl">
        {pages.map(([label, href]) => <Link key={href} href={href} className={item} onClick={() => setText('')}>{label}<span className="ml-2 text-xs text-ui-textMuted">Page</span></Link>)}
        {rows.map(row => <Link key={row.id} href={`${/summer camp/i.test(row.packageName) ? '/summer-camp-registrations' : '/registrations'}?search=${encodeURIComponent(row.customerName)}`} className={item} onClick={() => setText('')}><span dir="auto">{row.customerName}</span><span className="ml-2 text-xs text-ui-textMuted">{row.packageName}, {row.status.toLowerCase()}</span></Link>)}
        {state === 'loading' && <p className="px-3 py-2.5 text-sm text-ui-textMuted">Searching…</p>}
        {state === 'error' && <p className="px-3 py-2.5 text-sm text-ui-danger">Player search is unavailable right now.</p>}
        {state === 'idle' && !pages.length && !rows.length && <p className="px-3 py-2.5 text-sm text-ui-textMuted">Nothing found.</p>}
      </div>}
    </div>
  );
}
