'use client';

import { useEffect, useMemo, useState } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { peopleApi } from '../../lib/portalApi';
import { searchPeople, type Person } from '../../lib/people';

const SHOWN = 60;

/** Everybody who was ever registered, loaded when a window that needs them opens. */
export function usePeople(open: boolean) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    setError(null);
    peopleApi.list()
      .then((list) => { if (current) setPeople(list); })
      .catch((problem) => { if (current) setError(problem instanceof Error ? problem.message : 'The players could not be loaded.'); });
    return () => { current = false; };
  }, [open]);
  return { people, error };
}

/** Finds registered players by name, phone or package. Works for one or for many. */
export function PeoplePicker({
  people,
  error,
  selected,
  onPick,
  single = false,
  autoFocus = false,
}: {
  people: Person[] | null;
  error?: string | null;
  selected: ReadonlySet<string>;
  onPick: (person: Person) => void;
  single?: boolean;
  autoFocus?: boolean;
}) {
  const [search, setSearch] = useState('');
  const found = useMemo(() => searchPeople(people ?? [], search), [people, search]);
  return (
    <div>
      <div className="relative">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ui-textMuted" />
        <input
          type="search"
          aria-label="Search registered players"
          value={search}
          autoFocus={autoFocus}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (found.length === 1) onPick(found[0]); } }}
          placeholder="Name, phone or package"
          className="control-field border-ui-border bg-ui-surface !pl-11 text-ui-textPrimary"
        />
      </div>
      <div className="mt-2 max-h-[34vh] overflow-y-auto rounded-lg border border-ui-border">
        {error ? <p role="alert" className="p-4 text-sm text-ui-danger">{error}</p>
          : !people ? <p className="p-4 text-sm text-ui-textMuted">Loading players…</p>
          : !found.length ? <p className="p-4 text-sm text-ui-textMuted">{people.length ? 'Nobody matches this search.' : 'No players are registered yet.'}</p>
          : (
            <ul className="divide-y divide-ui-border">
              {found.slice(0, SHOWN).map((person) => {
                const on = selected.has(person.key);
                return (
                  <li key={person.key}>
                    <label className={`flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-ui-softBg ${on ? 'bg-brand-primaryBlue/10' : ''}`}>
                      <input type={single ? 'radio' : 'checkbox'} name={single ? 'registered-player' : undefined} checked={on} onChange={() => onPick(person)} className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block font-semibold text-ui-textPrimary">{person.name}{person.age != null ? <span className="ml-2 text-xs font-normal text-ui-textMuted">Age {person.age}</span> : null}</span>
                        <span className="block truncate text-xs text-ui-textMuted">{person.phone}{person.packages.length ? ` · ${person.packages.join(', ')}` : ''}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      {found.length > SHOWN && <p className="mt-1 text-xs text-ui-textMuted">Showing {SHOWN} of {found.length}. Type a name to find the others.</p>}
    </div>
  );
}
