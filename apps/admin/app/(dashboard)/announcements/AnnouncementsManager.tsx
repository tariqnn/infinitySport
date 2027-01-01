'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { apiClient } from '../../../lib/apiClient';
import { Chip, EditorPanel, Empty, Field, LoadFailed, Loading, PanelForm, RowButtons, Switch, Toolbar } from '../../_components/ui';
import { FileUpload } from '../../_components/FileUpload';
import { useCollection } from '../../_components/useCollection';

type Announcement = { id: string; title: string; body: string; isPinned: boolean; publishedAt: string; imageUrl: string | null };
const dayOf = (value: string) => value ? new Date(value).toISOString().split('T')[0] : '';

export function AnnouncementsManager() {
  const list = useCollection<Announcement>({
    noun: 'Announcement', nameOf: (item) => item.title,
    load: async () => (((await apiClient.getAnnouncements()) as any[]) || []).map((row) => ({ id: row.id, title: row.title || '', body: row.body || '', isPinned: Boolean(row.isPinned), publishedAt: row.publishedAt || '', imageUrl: row.imageUrl || null })),
    create: (payload) => apiClient.createAnnouncement(payload), update: (id, payload) => apiClient.updateAnnouncement(id, payload), remove: (id) => apiClient.deleteAnnouncement(id),
  });
  const item = list.current;
  const [media, setMedia] = useState('');
  useEffect(() => { setMedia(item?.imageUrl ?? ''); }, [item, list.editing]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); const date = data.get('startDate')?.toString() || '';
    // Keep the exact time when the day was not changed.
    const publishedAt = item && date === dayOf(item.publishedAt) ? new Date(item.publishedAt) : date ? new Date(date) : new Date();
    list.save({ title: data.get('title')?.toString().trim() || '', body: data.get('message')?.toString().trim() || '', imageUrl: media || null, publishedAt, isPinned: data.get('isPinned') === 'on' });
  }
  if (list.status === 'loading') return <Loading />;
  if (list.status === 'failed') return <LoadFailed onRetry={list.reload} />;
  return (
    <>
      <Toolbar count={list.items.length} noun="announcements" addLabel="Add an announcement" onAdd={() => list.open('new')} />
      {list.items.length ? (
        <ul className="glass-card divide-y divide-[var(--border-muted)]">
          {list.items.map((row) => <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 p-5"><div className="min-w-0 flex-1 basis-72"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 dir="auto" className="font-bold">{row.title}</h3>{row.isPinned && <Chip tone="blue">Shown first</Chip>}{row.imageUrl && <Chip tone="blue">Has a photo or video</Chip>}</div><p dir="auto" className="mt-1 max-w-3xl text-sm">{row.body}</p><p className="mt-2 text-xs text-[var(--text-muted)]">{row.publishedAt && new Date(row.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div><RowButtons name={row.title} onEdit={() => list.open(row)} onDelete={() => list.destroy(row)} disabled={list.pending} /></li>)}
        </ul>
      ) : <Empty title="No announcements yet" text="Share news with everyone who opens the website." action="Add an announcement" onAction={() => list.open('new')} />}
      {list.editing && (
        <EditorPanel title={item ? 'Edit announcement' : 'Add an announcement'} hint="Shown on the website only. It does not send a phone notification." onClose={list.close}>
          <PanelForm onSubmit={submit} label="Save announcement" pending={list.pending} error={list.error}>
            <Field label="Title"><input name="title" dir="auto" defaultValue={item?.title} className="surface-input" required /></Field>
            <Field label="Message"><textarea name="message" dir="auto" defaultValue={item?.body} rows={5} className="surface-input" required /></Field>
            <FileUpload label="Photo or video (optional)" type="media" currentUrl={media} onUploadComplete={setMedia} />
            <Field label="Date" hint="Leave empty to use today."><input type="date" name="startDate" defaultValue={item ? dayOf(item.publishedAt) : ''} className="surface-input" /></Field>
            <Switch name="isPinned" label="Show it first" hint="Puts it before the other announcements on the home page." on={item?.isPinned} />
          </PanelForm>
        </EditorPanel>
      )}
    </>
  );
}
