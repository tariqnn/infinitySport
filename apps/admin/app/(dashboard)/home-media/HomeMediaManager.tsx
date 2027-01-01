'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { DEFAULT_HOME_MEDIA, type HomeMediaItem } from '@infinity/types';
import { apiClient } from '../../../lib/apiClient';
import { FileUpload } from '../../_components/FileUpload';
import { WEBSITE } from '../../_components/nav';
import { useToast } from '../../_components/ToastProvider';
import { Field, LoadFailed, Loading } from '../../_components/ui';

const isVideo = (url: string) => /\.(mp4|webm|ogg|mov|m4v)(?:[?#]|$)/i.test(url);
const shown = (url: string) => (url.startsWith('/') ? `${WEBSITE}${url}` : url);

export function HomeMediaManager() {
  const { push } = useToast();
  const [state, setState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [items, setItems] = useState<HomeMediaItem[]>([]);
  const [partner, setPartner] = useState('');
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const saved = (await apiClient.getHomePage()) as { media?: HomeMediaItem[]; volleyballPartner?: string } | null;
      setItems(Array.isArray(saved?.media) ? saved.media : DEFAULT_HOME_MEDIA);
      setPartner(saved?.volleyballPartner ?? '');
      setChanged(false); setState('ready');
    } catch { setState('failed'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const edit = (next: HomeMediaItem[]) => { setItems(next); setChanged(true); };
  const move = (from: number, to: number) => { const next = [...items]; const [item] = next.splice(from, 1); next.splice(to, 0, item); edit(next); };

  async function save() {
    setSaving(true);
    try {
      await apiClient.updateHomePage({ media: items, volleyballPartner: partner });
      setChanged(false);
      push({ type: 'success', message: 'Saved. The website shows it within two minutes.' });
    } catch { push({ type: 'error', message: 'Not saved. Please press Save again.' }); } finally { setSaving(false); }
  }

  if (state === 'loading') return <Loading />;
  if (state === 'failed') return <LoadFailed onRetry={load} />;
  return (
    <div className="space-y-6">
      <section className="glass-card p-5 sm:p-6">
        <h2 className="text-lg font-bold">Add a photo or video</h2>
        <p className="mb-4 text-sm text-[var(--text-muted)]">It goes to the front of the row. Upright pictures look best.</p>
        <FileUpload key={items.length + (items[0]?.url ?? '')} label="Photo or video" type="media" onUploadComplete={(url) => { if (url) edit([{ url }, ...items]); }} />
      </section>
      {items.length ? (
        <ol className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((item, index) => (
            <li key={`${item.url}-${index}`} className="glass-card flex flex-col overflow-hidden">
              <div className="relative aspect-[3/4] bg-slate-100">
                {isVideo(item.url) ? <video src={shown(item.url)} controls muted preload="metadata" className="h-full w-full object-cover" /> : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={shown(item.url)} alt={item.title || `Photo ${index + 1}`} loading="lazy" className="h-full w-full object-cover" />
                )}
                <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-sm font-bold">{index + 1}</span>
              </div>
              <div className="space-y-3 p-4">
                <input aria-label={`Text on number ${index + 1}`} placeholder="Text on it (optional)" dir="auto" value={item.showTitle ? item.title ?? '' : ''} maxLength={80} onChange={(event) => edit(items.map((row, place) => place === index ? { ...row, title: event.target.value, showTitle: Boolean(event.target.value.trim()) } : row))} className="surface-input" />
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary flex-1" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move number ${index + 1} earlier`}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className="btn-secondary flex-1" disabled={index === items.length - 1} onClick={() => move(index, index + 1)} aria-label={`Move number ${index + 1} later`}><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" className="btn-secondary flex-1 !text-red-600" onClick={() => edit(items.filter((_, place) => place !== index))} aria-label={`Remove number ${index + 1}`}><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="glass-card p-6 text-sm">There are no photos or videos, so the home page leaves this row out.</p>}
      <section className="glass-card p-5 sm:p-6">
        <Field label="Volleyball partner" hint="Shown as “Powered by …” beside volleyball. Leave empty to show nothing."><input dir="auto" value={partner} maxLength={60} onChange={(event) => { setPartner(event.target.value); setChanged(true); }} className="surface-input" /></Field>
      </section>
      {changed && (
        <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-input)] bg-white p-3 pl-5 shadow-lg">
          <p className="font-semibold">Not on the website yet</p>
          <button type="button" onClick={save} disabled={saving} className="btn-primary max-sm:w-full">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      )}
    </div>
  );
}
