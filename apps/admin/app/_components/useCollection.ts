'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm, useOpenNew } from './ui';
import { useToast } from './ToastProvider';

type Options<T> = {
  /** Shown in messages, e.g. "Coach". */
  noun: string;
  nameOf: (item: T) => string;
  load: () => Promise<T[]>;
  create: (payload: any) => Promise<unknown>;
  update: (id: string, payload: any) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
};

/** Everything a "list with an edit panel" page needs. */
export function useCollection<T extends { id: string }>(options: Options<T>) {
  const settings = useRef(options); settings.current = options;
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter(); const confirm = useConfirm(); const { push } = useToast();

  const reload = useCallback(async () => {
    try { setItems(await settings.current.load()); setStatus('ready'); } catch (cause) { console.error('Failed to load list:', cause); setStatus('failed'); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const open = (item: T | 'new') => { setError(''); setEditing(item); };
  const close = useCallback(() => setEditing(null), []);
  useOpenNew(() => open('new'), status === 'ready');

  async function save(payload: unknown) {
    if (pending || !editing) return;
    setPending(true); setError('');
    try {
      if (editing === 'new') await settings.current.create(payload); else await settings.current.update(editing.id, payload);
      setEditing(null);
      push({ type: 'success', message: `${settings.current.noun} saved. The website shows it within two minutes.` });
      await reload(); router.refresh();
    } catch (cause) { console.error('Failed to save:', cause); setError('This was not saved. Check your internet and press Save again.'); } finally { setPending(false); }
  }

  async function destroy(item: T) {
    const name = settings.current.nameOf(item);
    if (!await confirm({ title: `Delete “${name}”?`, text: settings.current.noun === 'Message' ? 'This cannot be undone.' : 'It will be removed from the website. This cannot be undone.' })) return;
    setPending(true);
    try { await settings.current.remove(item.id); push({ type: 'success', message: `“${name}” was deleted.` }); await reload(); router.refresh(); } catch (cause) { console.error('Failed to delete:', cause); push({ type: 'error', message: `“${name}” was not deleted. Please try again.` }); } finally { setPending(false); }
  }

  return { items, status, reload, editing, current: editing && editing !== 'new' ? editing : undefined, open, close, pending, setPending, error, setError, save, destroy, push };
}
