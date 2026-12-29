'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AdminSidebar, Brand, NavLinks } from '../_components/AdminSidebar';
import { AdminTopbar, PhoneTabs } from '../_components/AdminTopbar';
import { CommandMenu } from '../_components/CommandMenu';
import { ConfirmProvider, Loading } from '../_components/ui';

function PhoneMenu({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  return <dialog ref={box} aria-label="Menu" className="panel" onClose={onClose}><div className="flex h-full flex-col"><div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-muted)] px-4"><div onClick={onClose}><Brand /></div><button type="button" onClick={onClose} aria-label="Close menu" className="icon-btn"><X className="h-5 w-5" /></button></div><NavLinks onNavigate={onClose} /></div></dialog>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [menu, setMenu] = useState(false); const [search, setSearch] = useState(false);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      // Not while an edit panel is open: leaving there must ask first.
      if (!document.querySelector('dialog[open]')) setSearch(true);
    };
    window.addEventListener('keydown', keys); return () => window.removeEventListener('keydown', keys);
  }, []);
  return (
    <ConfirmProvider>
      <div className="flex min-h-dvh bg-[var(--bg-shell)]">
        <AdminSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AdminTopbar onSearch={() => setSearch(true)} />
          <main className="flex-1 px-4 pb-28 pt-6 sm:px-8 lg:pb-12 lg:pt-8"><div className="mx-auto max-w-6xl space-y-6"><Suspense fallback={<Loading />}>{children}</Suspense></div></main>
        </div>
        <PhoneTabs onMenu={() => setMenu(true)} />
        {menu && <PhoneMenu onClose={() => setMenu(false)} />}
        {search && <CommandMenu onClose={() => setSearch(false)} />}
      </div>
    </ConfirmProvider>
  );
}
