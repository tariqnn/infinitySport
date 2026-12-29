'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, Plus, Search } from 'lucide-react';
import clsx from 'clsx';
import { NAV, WEBSITE } from './nav';

const ITEMS = NAV.flatMap((group) => group.items);
const COMMANDS = [
  ...ITEMS.map((item) => ({ label: item.label, hint: item.hint, icon: item.icon, href: item.href })),
  ...ITEMS.filter((item) => item.add).map((item) => ({ label: item.add!, hint: item.label, icon: Plus, href: `${item.href}?new=1` })),
  { label: 'View website', hint: 'Opens in a new tab', icon: ExternalLink, href: WEBSITE },
];

export function CommandMenu({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null); const list = useRef<HTMLUListElement>(null);
  const router = useRouter(); const [text, setText] = useState(''); const [at, setAt] = useState(0);
  useEffect(() => { box.current?.showModal(); }, []);
  const found = useMemo(() => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return COMMANDS;
    // Names first, then descriptions. "add" must find "Add a coach" before "address".
    const starts = (value: string) => { const parts = value.toLowerCase().split(/\s+/); return words.every((word) => parts.some((part) => part.startsWith(word))); };
    return [...COMMANDS.filter((item) => starts(item.label)), ...COMMANDS.filter((item) => !starts(item.label) && starts(`${item.label} ${item.hint}`))]; }, [text]);
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const go = (href: string) => { onClose(); if (href.startsWith('http')) window.open(href, '_blank', 'noopener'); else router.push(href); };
  return (
    <dialog ref={box} aria-label="Search the admin" className="command" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex items-center gap-3 border-b border-[var(--border-muted)] px-5"><Search className="h-5 w-5 shrink-0 text-slate-400" />
        <input autoFocus role="combobox" aria-expanded aria-controls="command-list" aria-activedescendant={found[at] ? `command-${at}` : undefined} value={text} placeholder="Where do you want to go?" aria-label="Search pages and actions" className="command-input"
          onChange={(event) => { setText(event.target.value); setAt(0); }}
          onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); setAt((n) => Math.min(n + 1, found.length - 1)); } else if (event.key === 'ArrowUp') { event.preventDefault(); setAt((n) => Math.max(n - 1, 0)); } else if (event.key === 'Enter' && found[at]) { event.preventDefault(); go(found[at].href); } }} /></div>
      <ul ref={list} id="command-list" role="listbox" aria-label="Results" className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2">
        {found.map((item, index) => <li key={item.href} id={`command-${index}`} role="option" aria-selected={index === at} onClick={() => go(item.href)} onMouseMove={() => setAt(index)} className={clsx('flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3', index === at && 'bg-[var(--primary-light)]')}><item.icon className="h-[18px] w-[18px] shrink-0 text-slate-500" /><span className="text-sm font-semibold">{item.label}</span><span className="ml-auto truncate text-xs text-[var(--text-muted)]">{item.hint}</span></li>)}
        {!found.length && <li className="px-3 py-8 text-center text-sm text-[var(--text-muted)]">Nothing found for “{text}”</li>}
      </ul>
    </dialog>
  );
}
