'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { apiClient } from '../../../lib/apiClient';
import { FileUpload } from '../../_components/FileUpload';
import { Chip, EditorPanel, Empty, Field, ItemCard, LoadFailed, Loading, PanelForm, Switch, Toolbar } from '../../_components/ui';
import { useCollection } from '../../_components/useCollection';

type CoachItem = { id: string; name: string; sport: string; description: string; quote: string | null; achievements: string[]; imageUrl: string; order: number; isActive: boolean };

const appBaseUrl = (process.env.NEXT_PUBLIC_APP_BASE_URL || '').replace(/\/$/, '');
const resolveMediaUrl = (url: string) => !url || /^https?:\/\//.test(url) ? url : `${appBaseUrl}${url}`;

function normalizeCoach(input: any): CoachItem {
  return {
    id: input.id, name: input.name || '', sport: input.sport || '', description: input.description || '', quote: input.quote || null,
    achievements: Array.isArray(input.achievements) ? input.achievements.filter((entry: unknown) => typeof entry === 'string' && entry.trim().length > 0) : [],
    imageUrl: input.imageUrl || '', order: typeof input.order === 'number' ? input.order : 0, isActive: input.isActive !== false,
  };
}

export function CoachesManager() {
  const coaches = useCollection<CoachItem>({
    noun: 'Coach', nameOf: (coach) => coach.name,
    load: async () => ((await apiClient.getCoaches()) || []).map(normalizeCoach),
    create: (payload) => apiClient.createCoach(payload), update: (id, payload) => apiClient.updateCoach(id, payload), remove: (id) => apiClient.deleteCoach(id),
  });
  const [search, setSearch] = useState('');
  const shown = useMemo(() => coaches.items.filter((coach) => `${coach.name} ${coach.sport}`.toLowerCase().includes(search.trim().toLowerCase())), [coaches.items, search]);

  if (coaches.status === 'loading') return <Loading />;
  if (coaches.status === 'failed') return <LoadFailed onRetry={coaches.reload} />;
  return (
    <>
      <Toolbar count={shown.length} noun="coaches" search={search} onSearch={setSearch} addLabel="Add a coach" onAdd={() => coaches.open('new')} />
      {shown.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((coach) => <ItemCard key={coach.id} image={resolveMediaUrl(coach.imageUrl)} title={coach.name} meta={<span dir="auto">{coach.sport}</span>} chip={coach.isActive ? <Chip tone="green">On website</Chip> : <Chip>Hidden</Chip>} onEdit={() => coaches.open(coach)} onDelete={() => coaches.destroy(coach)} disabled={coaches.pending}><p dir="auto" className="mt-2 line-clamp-2 text-sm">{coach.description}</p></ItemCard>)}
        </div>
      ) : search ? <Empty title="No coach matches your search" /> : <Empty title="No coaches yet" text="Add your team so families know who will train their children." action="Add a coach" onAction={() => coaches.open('new')} />}
      {coaches.editing && <EditorPanel title={coaches.current ? coaches.current.name : 'Add a coach'} hint="Shown on the Coaches page of the website." onClose={coaches.close}><CoachForm key={coaches.current?.id ?? 'new'} coach={coaches.current} pending={coaches.pending} error={coaches.error} onError={coaches.setError} onSave={coaches.save} /></EditorPanel>}
    </>
  );
}

function CoachForm({ coach, pending, error, onError, onSave }: { coach?: CoachItem; pending: boolean; error: string; onError: (text: string) => void; onSave: (payload: unknown) => void }) {
  const [imageUrl, setImageUrl] = useState(coach?.imageUrl ?? '');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!imageUrl) { onError('Please add a photo of the coach first.'); return; }
    const data = new FormData(event.currentTarget); const text = (name: string) => data.get(name)?.toString().trim() || '';
    onSave({
      name: text('name'), sport: text('sport'), description: text('description'), quote: text('quote') || (coach ? '' : undefined),
      achievements: text('achievements').split('\n').map((item) => item.trim()).filter(Boolean),
      imageUrl, order: Number(data.get('order') || 0), isActive: data.get('isActive') === 'on',
    });
  }
  return (
    <PanelForm onSubmit={submit} label="Save coach" pending={pending} error={error}>
      <FileUpload label="Photo" type="image" currentUrl={resolveMediaUrl(imageUrl)} onUploadComplete={setImageUrl} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name"><input name="name" dir="auto" defaultValue={coach?.name} className="surface-input" required /></Field>
        <Field label="Sport"><input name="sport" dir="auto" defaultValue={coach?.sport} placeholder="Basketball" className="surface-input" required /></Field>
      </div>
      <Field label="About"><textarea name="description" dir="auto" defaultValue={coach?.description} rows={5} className="surface-input" required /></Field>
      <Field label="Achievements" hint="One on each line."><textarea name="achievements" dir="auto" defaultValue={coach?.achievements.join('\n')} rows={4} className="surface-input" /></Field>
      <Field label="Quote (optional)"><input name="quote" dir="auto" defaultValue={coach?.quote ?? ''} className="surface-input" /></Field>
      <Field label="Place in the list" hint="Lower numbers come first."><input type="number" name="order" defaultValue={coach?.order ?? 0} className="surface-input" /></Field>
      <Switch name="isActive" label="Show on the website" on={coach?.isActive !== false} />
    </PanelForm>
  );
}
