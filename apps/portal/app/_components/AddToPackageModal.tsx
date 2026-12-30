'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal, Select } from './ui';
import { PeoplePicker, usePeople } from './PeoplePicker';
import { packageRegistrationsApi, packagesApi } from '../../lib/portalApi';
import { SUMMER_CAMPS, type Person } from '../../lib/people';

export type PersonDetails = Pick<Person, 'key' | 'name' | 'phone' | 'email' | 'age'> & { packages?: string[] };
type Choice = { name: string; price: number | null };
type Outcome = { name: string; outcome: 'added' | 'already' | 'failed'; message?: string };

const same = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();
function todayInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
const players = (count: number) => `${count} player${count === 1 ? '' : 's'}`;

/** Puts players who are already known into one more package. Nobody types a name again. */
export function AddToPackageModal({
  open,
  onClose,
  onChanged,
  people: given = [],
  startPackage = '',
  onlyPackages,
}: {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
  /** Players chosen before this window opened. Empty means: choose them here. */
  people?: PersonDetails[];
  startPackage?: string;
  /** Limits the choice, for example to the summer camps. */
  onlyPackages?: readonly string[];
}) {
  const { people, error: peopleError } = usePeople(open);
  const [packages, setPackages] = useState<Choice[] | null>(null);
  const [chosen, setChosen] = useState<Map<string, PersonDetails>>(new Map());
  const [packageName, setPackageName] = useState('');
  const [startsAt, setStartsAt] = useState(todayInput);
  const [price, setPrice] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [results, setResults] = useState<Outcome[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onlyKey = onlyPackages?.join('|') ?? '';

  useEffect(() => {
    if (!open) return;
    setChosen(new Map(given.map((person) => [person.key, person])));
    setStartsAt(todayInput()); setPrice(''); setProgress(null); setResults(null); setError(null);
    let current = true;
    const allowed = onlyKey ? onlyKey.split('|') : null;
    packagesApi.list()
      .then((list) => {
        if (!current) return;
        const all: Choice[] = list.map((item) => ({ name: item.name, price: item.currentPriceJod }));
        for (const name of allowed ?? SUMMER_CAMPS) if (!all.some((item) => same(item.name, name))) all.push({ name, price: null });
        const shown = all.filter((item) => !allowed || allowed.some((name) => same(name, item.name))).sort((left, right) => left.name.localeCompare(right.name));
        setPackages(shown);
        setPackageName(shown.find((item) => same(item.name, startPackage))?.name ?? (shown.length === 1 ? shown[0].name : ''));
      })
      .catch((problem) => { if (current) setError(problem instanceof Error ? problem.message : 'The packages could not be loaded.'); });
    return () => { current = false; };
    // Only when the window opens: the page behind it may refresh while somebody is choosing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const known = useMemo(() => new Map((people ?? []).map((person) => [person.key, person])), [people]);
  const pkg = packages?.find((item) => item.name === packageName);
  useEffect(() => { setPrice(pkg?.price != null ? String(pkg.price) : ''); }, [pkg]);

  const list = Array.from(chosen.values());
  const isIn = (person: PersonDetails) => (known.get(person.key)?.packages ?? person.packages ?? []).some((name) => same(name, packageName));
  const already = packageName ? list.filter(isIn) : [];
  const targets = packageName ? list.filter((person) => !isIn(person)) : list;
  const noPhone = targets.filter((person) => !person.phone.trim());
  const amount = Number(price);
  const priceOk = price.trim() !== '' && Number.isInteger(amount) && amount >= 0;
  const busy = progress !== null && !results;
  const ready = people !== null && Boolean(packageName) && targets.length > 0 && !noPhone.length && priceOk && Boolean(startsAt) && !busy;

  function toggle(person: PersonDetails) {
    setChosen((current) => { const next = new Map(current); if (!next.delete(person.key)) next.set(person.key, person); return next; });
  }

  async function run(todo: PersonDetails[]) {
    setError(null); setResults(null); setProgress(0);
    const all: Outcome[] = [];
    for (const person of todo) {
      try {
        await packageRegistrationsApi.bulkCreateForPerson({
          person: { customerName: person.name, customerPhone: person.phone, customerEmail: person.email, customerAge: person.age },
          registrations: [{ packageName, basePriceJod: amount, periodStartsAt: startsAt }],
        });
        all.push({ name: person.name, outcome: 'added' });
      } catch (problem) {
        const message = problem instanceof Error ? problem.message : 'Not saved';
        all.push({ name: person.name, outcome: /already registered/i.test(message) ? 'already' : 'failed', message });
      }
      setProgress(all.length);
    }
    setResults(all);
    onChanged?.();
  }

  const failed = results?.filter((item) => item.outcome === 'failed') ?? [];
  const added = results?.filter((item) => item.outcome === 'added').length ?? 0;
  const skipped = results?.filter((item) => item.outcome === 'already') ?? [];

  return (
    <Modal open={open} onClose={busy ? () => undefined : onClose} title="Add registered players to a package" description="Their name, phone, email and age are used again. Their other packages stay as they are." size="lg">
      <div className="space-y-4 text-sm text-ui-textPrimary">
        {error && <p role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-ui-danger">{error}</p>}
        {results ? (
          <>
            <p role="status" className="rounded-lg bg-ui-success/10 p-3 font-semibold text-ui-success">{players(added)} added to {packageName}.</p>
            {skipped.length > 0 && <p>Already in this package: {skipped.map((item) => item.name).join(', ')}.</p>}
            {failed.length > 0 && <div role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-ui-danger"><p className="font-semibold">Not added:</p><ul className="mt-1 list-disc pl-5">{failed.map((item) => <li key={item.name}>{item.name}: {item.message}</li>)}</ul></div>}
            <div className="flex justify-end gap-2">
              {failed.length > 0 && <Button variant="secondary" onClick={() => void run(targets.filter((person) => failed.some((item) => item.name === person.name)))}>Try these again</Button>}
              <Button onClick={onClose}>Done</Button>
            </div>
          </>
        ) : (
          <>
            {given.length === 0 && <PeoplePicker people={people} error={peopleError} selected={new Set(chosen.keys())} onPick={toggle} autoFocus />}
            {given.length > 0 && peopleError && <p role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-ui-danger">{peopleError}</p>}
            {list.length > 0 && (
              <ul aria-label="Chosen players" className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
                {list.map((person) => (
                  <li key={person.key}><button type="button" disabled={busy} onClick={() => toggle(person)} aria-label={`Remove ${person.name}`} className="min-h-9 rounded-full border border-ui-border bg-ui-softBg px-3 text-sm font-semibold hover:border-ui-danger/40"><span dir="auto">{person.name}</span> <span aria-hidden className="ml-1 text-ui-textMuted">×</span></button></li>
                ))}
              </ul>
            )}
            <Select label="New package" value={packageName} onChange={(event) => setPackageName(event.target.value)} disabled={busy} required>
              <option value="">{packages ? 'Choose a package' : 'Loading packages…'}</option>
              {packages?.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
            </Select>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Start date" type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} disabled={busy} required />
              <Input label="Price for each player (JOD)" type="number" min={0} step={1} value={price} onChange={(event) => setPrice(event.target.value)} disabled={busy} required />
            </div>
            {already.length > 0 && <p className="rounded-lg bg-ui-warning/10 p-3">Already in this package, so they are skipped: {already.map((person) => person.name).join(', ')}.</p>}
            {noPhone.length > 0 && <p role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-ui-danger">These players have no phone number yet: {noPhone.map((person) => person.name).join(', ')}. Register them first, or remove them here.</p>}
            <p className="text-ui-textMuted">They start as unpaid. Record the payment in the list as usual.</p>
            <div className="flex items-center justify-end gap-2">
              {busy && <span role="status" className="mr-auto">{progress} of {targets.length} done…</span>}
              <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
              <Button onClick={() => void run(targets)} disabled={!ready} isLoading={busy}>Add {players(targets.length)}</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
