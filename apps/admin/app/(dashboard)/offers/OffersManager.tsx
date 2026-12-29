'use client';

import type { FormEvent } from 'react';
import { Check } from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import { Chip, EditorPanel, Empty, Field, ItemCard, LoadFailed, Loading, PanelForm, Toolbar } from '../../_components/ui';
import { useCollection } from '../../_components/useCollection';

type Offer = { id: string; name: string; pricePerMonth: number; badge: string; description: string; features: string[]; order: number };

export function OffersManager() {
  const offers = useCollection<Offer>({
    noun: 'Offer', nameOf: (offer) => offer.name,
    load: async () => ((await apiClient.getOffers()) || []).map((row: any) => ({ id: row.id, name: row.name || '', pricePerMonth: Number(row.pricePerMonth) || 0, badge: row.badge || '', description: row.description || '', features: row.features || [], order: Number(row.order) || 0 })),
    create: (payload) => apiClient.createOffer(payload), update: (id, payload) => apiClient.updateOffer(id, payload), remove: (id) => apiClient.deleteOffer(id),
  });
  const offer = offers.current;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); const text = (name: string) => data.get(name)?.toString().trim() || '';
    offers.save({ name: text('name'), pricePerMonth: Math.max(0, parseInt(text('price'), 10) || 0), badge: text('badge') || (offer ? '' : undefined), description: text('description'), features: text('features').split('\n').map((line) => line.trim()).filter(Boolean), order: offer?.order ?? 0 });
  }
  if (offers.status === 'loading') return <Loading />;
  if (offers.status === 'failed') return <LoadFailed onRetry={offers.reload} />;
  return (
    <>
      <Toolbar count={offers.items.length} noun="offers" addLabel="Add an offer" onAdd={() => offers.open('new')} />
      {offers.items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {offers.items.map((item) => (
            <ItemCard key={item.id} picture={false} title={item.name} chip={item.badge ? <Chip tone="blue">{item.badge}</Chip> : undefined} onEdit={() => offers.open(item)} onDelete={() => offers.destroy(item)} disabled={offers.pending}>
              <p className="mt-2 font-display text-2xl font-bold">{item.pricePerMonth ? <>{item.pricePerMonth} JOD <span className="font-sans text-sm font-normal text-[var(--text-muted)]">a month</span></> : 'Custom price'}</p>
              <p dir="auto" className="mt-2 text-sm text-[var(--text-muted)]">{item.description}</p>
              <ul className="mt-3 space-y-1.5 text-sm">{item.features.map((feature, index) => <li key={index} dir="auto" className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-green)]" />{feature}</li>)}</ul>
            </ItemCard>
          ))}
        </div>
      ) : <Empty title="No offers yet" text="Add a membership plan and it appears on the Offers page." action="Add an offer" onAction={() => offers.open('new')} />}
      {offers.editing && (
        <EditorPanel title={offer ? offer.name : 'Add an offer'} hint="Shown on the Offers page of the website." onClose={offers.close}>
          <PanelForm onSubmit={submit} label="Save offer" pending={offers.pending} error={offers.error}>
            <Field label="Name"><input name="name" dir="auto" defaultValue={offer?.name} className="surface-input" required /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Price a month (JOD)" hint="Write 0 to show “Custom”."><input name="price" type="number" min={0} step={1} inputMode="numeric" defaultValue={offer?.pricePerMonth ?? ''} className="surface-input" required /></Field>
              <Field label="Label (optional)" hint="A small tag, such as “Best value”."><input name="badge" dir="auto" defaultValue={offer?.badge} className="surface-input" /></Field>
            </div>
            <Field label="Description"><textarea name="description" dir="auto" defaultValue={offer?.description} rows={3} className="surface-input" /></Field>
            <Field label="What is included" hint="One on each line."><textarea name="features" dir="auto" defaultValue={offer?.features.join('\n')} rows={6} className="surface-input" /></Field>
          </PanelForm>
        </EditorPanel>
      )}
    </>
  );
}
