'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ImageIcon, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import clsx from 'clsx';

const TONES = {
  green: 'bg-emerald-50 text-emerald-800', amber: 'bg-amber-50 text-amber-800', red: 'bg-red-50 text-red-700', blue: 'bg-blue-50 text-blue-800', gray: 'bg-slate-100 text-slate-700',
};
export function Chip({ tone = 'gray', children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={clsx('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', TONES[tone])}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />{children}</span>;
}

/* ---------- Are you sure? ---------- */

type Question = { title: string; text?: string; yes?: string; no?: string };
const ConfirmContext = createContext<(question: Question) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const answer = useRef<(value: boolean) => void>(() => {});
  const box = useRef<HTMLDialogElement>(null);
  const ask = useCallback((next: Question) => new Promise<boolean>((resolve) => { answer.current(false); answer.current = resolve; setQuestion(next); }), []);
  const finish = (value: boolean) => { answer.current(value); answer.current = () => {}; setQuestion(null); };
  useEffect(() => { if (question) box.current?.showModal(); }, [question]);
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {question && (
        <dialog ref={box} role="alertdialog" aria-labelledby="ask-title" onClose={() => finish(false)} className="ask">
          <div className="flex gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><AlertTriangle className="h-5 w-5" /></span>
            <div className="min-w-0"><h2 id="ask-title" dir="auto" className="text-lg font-bold">{question.title}</h2>{question.text && <p className="mt-1 text-sm text-[var(--text-muted)]">{question.text}</p>}</div>
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" autoFocus onClick={() => finish(false)} className="btn-secondary">{question.no ?? 'Keep it'}</button>
            <button type="button" onClick={() => finish(true)} className="btn-danger">{question.yes ?? 'Yes, delete'}</button>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
}

/* ---------- Side panel for adding and editing ---------- */

const PanelContext = createContext<() => void>(() => {});

export function EditorPanel({ title, hint, onClose, children }: { title: string; hint?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const changed = useRef(false);
  const id = useId();
  const confirm = useConfirm();
  useEffect(() => {
    box.current?.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
  }, []);
  const leave = useCallback(async () => {
    if (!changed.current || await confirm({ title: 'Leave without saving?', text: 'Your changes will be lost.', yes: 'Leave', no: 'Keep editing' })) onClose();
  }, [confirm, onClose]);
  return (
    <dialog
      ref={box}
      aria-labelledby={id}
      className="panel"
      onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); void leave(); }}
      onClose={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) void leave(); }}
      onChange={() => { changed.current = true; }}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border-muted)] px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0"><h2 id={id} dir="auto" className="font-display text-xl font-bold">{title}</h2>{hint && <p className="mt-0.5 text-sm text-[var(--text-muted)]">{hint}</p>}</div>
          <button type="button" onClick={() => void leave()} aria-label="Close" className="icon-btn"><X className="h-5 w-5" /></button>
        </header>
        <PanelContext.Provider value={() => void leave()}>{children}</PanelContext.Provider>
      </div>
    </dialog>
  );
}

export function PanelForm({ onSubmit, action, label, pending, disabled, error, children }: { onSubmit?: (event: FormEvent<HTMLFormElement>) => void; action?: (data: FormData) => void; label: string; pending?: boolean; disabled?: boolean; error?: string; children: ReactNode }) {
  const close = useContext(PanelContext);
  return (
    <form onSubmit={onSubmit} action={action} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-7">{children}</div>
      <footer className="space-y-3 border-t border-[var(--border-muted)] bg-white px-5 py-4 sm:px-7">
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={close} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={pending || disabled} className="btn-primary min-w-32">{pending ? 'Saving…' : label}</button>
        </div>
      </footer>
    </form>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={clsx('block text-sm font-semibold', className)}>{label}<div className="mt-1.5">{children}</div>{hint && <span className="mt-1.5 block text-[13px] font-normal leading-snug text-[var(--text-muted)]">{hint}</span>}</label>;
}

export function Switch({ name, label, hint, on, checked, onChange }: { name?: string; label: string; hint?: string; on?: boolean; checked?: boolean; onChange?: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--border-muted)] p-4">
      <span className="min-w-0"><span className="block text-sm font-semibold">{label}</span>{hint && <span className="mt-0.5 block text-[13px] text-[var(--text-muted)]">{hint}</span>}</span>
      <input type="checkbox" role="switch" name={name} defaultChecked={on} checked={checked} onChange={onChange && ((event) => onChange(event.target.checked))} className="switch" />
    </label>
  );
}

/* ---------- Lists ---------- */

export function Toolbar({ count, noun, search, onSearch, addLabel, onAdd, children }: { count: number; noun: string; search?: string; onSearch?: (value: string) => void; addLabel?: string; onAdd?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {onSearch && <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search" aria-label={`Search ${noun}`} className="surface-input !pl-10" /></div>}
      <p className="text-sm text-[var(--text-muted)] sm:mr-auto">{count} {count === 1 ? noun.replace(/ies$/, 'y').replace(/ches$/, 'ch').replace(/s$/, '') : noun}</p>
      {children}
      {onAdd && <button type="button" onClick={onAdd} className="btn-primary max-sm:w-full"><Plus className="h-4 w-4" />{addLabel}</button>}
    </div>
  );
}

export function Loading() {
  return <div role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><span className="sr-only">Loading</span>{[0, 1, 2, 3, 4, 5].map((n) => <div key={n} className="h-44 animate-pulse rounded-2xl bg-slate-200/60" />)}</div>;
}
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return <div className="glass-card p-10 text-center"><p className="font-semibold">This list could not load</p><p className="mt-1 text-sm text-[var(--text-muted)]">Your website has not changed.</p><button type="button" onClick={onRetry} className="btn-secondary mt-5">Try again</button></div>;
}
export function Empty({ title, text, action, onAction }: { title: string; text?: string; action?: string; onAction?: () => void }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><p className="font-semibold">{title}</p>{text && <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-muted)]">{text}</p>}{action && <button type="button" onClick={onAction} className="btn-primary mt-5"><Plus className="h-4 w-4" />{action}</button>}</div>;
}

export function RowButtons({ name, onEdit, onDelete, disabled }: { name: string; onEdit: () => void; onDelete: () => void; disabled?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" onClick={onEdit} aria-label={`Edit ${name}`} className="btn-quiet"><Pencil className="h-4 w-4" />Edit</button>
      <button type="button" onClick={onDelete} disabled={disabled} aria-label={`Delete ${name}`} title="Delete" className="icon-btn hover:!bg-red-50 hover:!text-red-600"><Trash2 className="h-4 w-4" /></button>
    </div>
  );
}

export function ItemCard({ image, picture = true, title, meta, chip, children, onEdit, onDelete, disabled }: { image?: string; picture?: boolean; title: string; meta?: ReactNode; chip?: ReactNode; children?: ReactNode; onEdit: () => void; onDelete: () => void; disabled?: boolean }) {
  return (
    <article className="glass-card flex flex-col overflow-hidden">
      {picture && (
        <button type="button" tabIndex={-1} aria-hidden onClick={onEdit} className="relative block aspect-[16/10] w-full overflow-hidden bg-slate-100">
          <ImageIcon className="absolute inset-0 m-auto h-8 w-8 text-slate-300" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image && <img src={image} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="relative h-full w-full object-cover object-top" />}
        </button>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3"><h3 dir="auto" className="min-w-0 break-words text-base font-bold">{title}</h3>{chip}</div>
        {meta && <div className="mt-0.5 text-sm text-[var(--text-muted)]">{meta}</div>}
        {children}
        <div className="-mb-2 -ml-3 mt-auto pt-4"><RowButtons name={title} onEdit={onEdit} onDelete={onDelete} disabled={disabled} /></div>
      </div>
    </article>
  );
}

/** Links like /coaches?new=1 open the page ready to add. */
export function useOpenNew(open: () => void, ready = true) {
  const params = useSearchParams(); const router = useRouter(); const pathname = usePathname();
  const run = useRef(open); run.current = open;
  const wanted = params.get('new') === '1';
  useEffect(() => { if (wanted && ready) { run.current(); router.replace(pathname, { scroll: false }); } }, [wanted, ready, router, pathname]);
}
