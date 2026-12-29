import type { ReactNode } from 'react';

export function PageHero({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0"><h1 className="font-display text-[1.75rem] font-bold leading-tight tracking-tight">{title}</h1>{description && <p className="mt-1 max-w-2xl text-[var(--text-muted)]">{description}</p>}</div>
      {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
    </header>
  );
}
