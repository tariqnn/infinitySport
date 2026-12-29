'use client';

import { useState, type FormEvent } from 'react';
import { apiClient } from '../../../lib/apiClient';
import { FileUpload } from '../../_components/FileUpload';
import { EditorPanel, Empty, Field, ItemCard, LoadFailed, Loading, PanelForm, Toolbar } from '../../_components/ui';
import { useCollection } from '../../_components/useCollection';

type Facility = { id: string; name: string; description: string; imageUrl: string };

export function FacilitiesManager() {
  const facilities = useCollection<Facility>({
    noun: 'Facility', nameOf: (facility) => facility.name,
    load: async () => ((await apiClient.getFacilities()) || []).map((row: any) => ({ id: row.id, name: row.name || '', description: row.description || '', imageUrl: row.imageUrl || '' })),
    create: (payload) => apiClient.createFacility(payload), update: (id, payload) => apiClient.updateFacility(id, payload), remove: (id) => apiClient.deleteFacility(id),
  });
  if (facilities.status === 'loading') return <Loading />;
  if (facilities.status === 'failed') return <LoadFailed onRetry={facilities.reload} />;
  return (
    <>
      <Toolbar count={facilities.items.length} noun="facilities" addLabel="Add a facility" onAdd={() => facilities.open('new')} />
      {facilities.items.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{facilities.items.map((facility) => <ItemCard key={facility.id} image={facility.imageUrl} title={facility.name} onEdit={() => facilities.open(facility)} onDelete={() => facilities.destroy(facility)} disabled={facilities.pending}><p dir="auto" className="mt-1 line-clamp-3 text-sm text-[var(--text-muted)]">{facility.description}</p></ItemCard>)}</div>
        : <Empty title="No facilities added yet" text="The website shows its standard courts until you add your own with real photos." action="Add a facility" onAction={() => facilities.open('new')} />}
      {facilities.editing && <EditorPanel title={facilities.current ? facilities.current.name : 'Add a facility'} hint="Shown on the Facilities page of the website." onClose={facilities.close}><FacilityForm key={facilities.current?.id ?? 'new'} facility={facilities.current} pending={facilities.pending} error={facilities.error} onSave={facilities.save} /></EditorPanel>}
    </>
  );
}

function FacilityForm({ facility, pending, error, onSave }: { facility?: Facility; pending: boolean; error: string; onSave: (payload: unknown) => void }) {
  const [imageUrl, setImageUrl] = useState(facility?.imageUrl ?? '');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    onSave({ name: data.get('name')?.toString().trim() || '', description: data.get('description')?.toString().trim() || '', imageUrl: imageUrl || null });
  }
  return (
    <PanelForm onSubmit={submit} label="Save facility" pending={pending} error={error}>
      <FileUpload label="Photo" type="image" currentUrl={imageUrl} onUploadComplete={setImageUrl} />
      <Field label="Name"><input name="name" dir="auto" defaultValue={facility?.name} placeholder="Basketball court" className="surface-input" required /></Field>
      <Field label="Description"><textarea name="description" dir="auto" defaultValue={facility?.description} rows={5} className="surface-input" /></Field>
    </PanelForm>
  );
}
