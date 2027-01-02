'use client';

import { useState } from 'react';
import { Check, Mail, Phone, Trash2, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiClient } from '../../../lib/apiClient';
import { Chip, Empty, LoadFailed, Loading, Toolbar } from '../../_components/ui';
import { useCollection } from '../../_components/useCollection';

type Message = { id: string; name: string; email: string; phone: string; message: string; answeredAt: string | null; createdAt: string };

const when = (value: string) => new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Amman' });
const reply = (item: Message) => `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent('Infinity Sports')}&body=${encodeURIComponent(`\n\n${item.name}:\n${item.message}`)}`;

export function MessagesManager() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const messages = useCollection<Message>({
    noun: 'Message', nameOf: (item) => `Message from ${item.name}`,
    load: async () => (await apiClient.getMessages()) || [],
    create: async () => undefined, update: async () => undefined, remove: (id) => apiClient.deleteMessage(id),
  });
  async function mark(item: Message) {
    messages.setPending(true);
    try { await apiClient.updateMessage(item.id, { answered: !item.answeredAt }); await messages.reload(); router.refresh(); } catch (cause) { console.error('Failed to mark message:', cause); messages.push({ type: 'error', message: 'This was not saved. Please try again.' }); } finally { messages.setPending(false); }
  }
  if (messages.status === 'loading') return <Loading />;
  if (messages.status === 'failed') return <LoadFailed onRetry={messages.reload} />;
  const wanted = search.trim().toLowerCase();
  const shown = messages.items.filter((item) => `${item.name} ${item.email} ${item.phone} ${item.message}`.toLowerCase().includes(wanted)).sort((a, b) => Number(Boolean(a.answeredAt)) - Number(Boolean(b.answeredAt)));
  return (
    <>
      <Toolbar count={shown.length} noun="messages" search={search} onSearch={setSearch} />
      {shown.length ? (
        <ul className="space-y-4">
          {shown.map((item) => (
            <li key={item.id} className="glass-card p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><h2 dir="auto" className="break-words text-base font-bold">{item.name}</h2><p className="text-sm text-[var(--text-muted)]">{when(item.createdAt)}</p></div>
                {item.answeredAt ? <Chip tone="green">Answered</Chip> : <Chip tone="amber">New</Chip>}
              </div>
              <p dir="auto" className="mt-3 whitespace-pre-wrap break-words">{item.message}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <a href={reply(item)} className="btn-secondary min-w-0 max-w-full"><Mail className="h-4 w-4 shrink-0" /><span className="truncate">{item.email}</span></a>
                {item.phone && <a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`} dir="ltr" className="btn-secondary"><Phone className="h-4 w-4" />{item.phone}</a>}
                <button type="button" disabled={messages.pending} onClick={() => void mark(item)} className="btn-quiet">{item.answeredAt ? <><Undo2 className="h-4 w-4" />Mark as new</> : <><Check className="h-4 w-4" />Mark as answered</>}</button>
                <button type="button" disabled={messages.pending} onClick={() => void messages.destroy(item)} aria-label={`Delete message from ${item.name}`} title="Delete" className="icon-btn ml-auto hover:!bg-red-50 hover:!text-red-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty title={wanted ? 'No message matches your search' : 'No messages yet'} text={wanted ? undefined : 'When somebody writes from the website, it appears here.'} />}
    </>
  );
}
