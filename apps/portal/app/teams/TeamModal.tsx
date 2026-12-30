'use client';

import { useEffect, useState } from 'react';
import { TrashIcon } from '@heroicons/react/24/outline';
import { PeoplePicker } from '../_components/PeoplePicker';
import { Button, Input, Modal, Select, Textarea } from '../_components/ui';
import { coachesApi, teamsApi } from '../../lib/portalApi';
import { findPerson, personKey, TEAM_MAX_PLAYERS, TEAM_SPORTS, type Person, type Team, type TeamMember } from '../../lib/people';

type Coach = { firstName?: string; lastName?: string };
const EMPTY = { name: '', sport: TEAM_SPORTS[0] as string, ageGroup: '', coachName: '', notes: '' };

export function TeamModal({ team, people, peopleError, onClose, onSaved }: { team: Team | 'new' | null; people: Person[] | null; peopleError: string | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [coaches, setCoaches] = useState<string[]>([]);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!team) return;
    setForm(team === 'new' ? EMPTY : { name: team.name, sport: team.sport, ageGroup: team.ageGroup, coachName: team.coachName, notes: team.notes });
    setMembers(team === 'new' ? [] : team.members);
    setNewName(''); setNewPhone(''); setError(null);
    coachesApi.list().then((list) => setCoaches((list as Coach[]).map((coach) => `${coach.firstName ?? ''} ${coach.lastName ?? ''}`.trim()).filter(Boolean))).catch(() => setCoaches([]));
  }, [team]);

  const keyOf = (member: TeamMember) => findPerson(people ?? [], member)?.key ?? personKey(member.name, member.phone);
  const change = (index: number, patch: Partial<TeamMember>) => { setError(null); setMembers((list) => list.map((member, at) => (at === index ? { ...member, ...patch } : member))); };

  function add(member: TeamMember) {
    if (members.length >= TEAM_MAX_PLAYERS) { setError(`A team can have at most ${TEAM_MAX_PLAYERS} players.`); return false; }
    if (members.some((other) => keyOf(other) === keyOf(member))) { setError(`${member.name} is already in this team.`); return false; }
    setError(null); setMembers((list) => [...list, member]); return true;
  }
  function pick(person: Person) {
    if (members.some((member) => keyOf(member) === person.key)) { setError(null); setMembers((list) => list.filter((member) => keyOf(member) !== person.key)); return; }
    add({ registrationId: person.registrationId, name: person.name, phone: person.phone, age: person.age, number: null, position: '' });
  }
  function addNew() {
    if (!newName.trim()) return;
    if (add({ registrationId: null, name: newName.trim(), phone: newPhone.trim(), age: null, number: null, position: '' })) { setNewName(''); setNewPhone(''); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!team) return;
    setSaving(true); setError(null);
    // Keep the newest phone and age of registered players.
    const fresh = members.map((member) => { const person = findPerson(people ?? [], member); return person ? { ...member, registrationId: person.registrationId, name: person.name, phone: person.phone, age: person.age } : member; });
    try {
      const data = { ...form, members: fresh };
      if (team === 'new') await teamsApi.create(data); else await teamsApi.update(team, data);
      onSaved();
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'The team was not saved.'); } finally { setSaving(false); }
  }

  return (
    <Modal open={team !== null} onClose={saving ? () => undefined : onClose} title={team === 'new' ? 'New team' : 'Edit team'} size="xl">
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Team name" value={form.name} maxLength={80} required placeholder="Example: Warriors U12" onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <Select label="Sport" value={form.sport} onChange={(event) => setForm({ ...form, sport: event.target.value })}>{TEAM_SPORTS.map((sport) => <option key={sport}>{sport}</option>)}</Select>
          <Input label="Age group" value={form.ageGroup} maxLength={40} placeholder="Example: U12 boys" onChange={(event) => setForm({ ...form, ageGroup: event.target.value })} />
          <Input label="Coach" value={form.coachName} maxLength={120} list="team-coaches" placeholder="Choose or type a name" onChange={(event) => setForm({ ...form, coachName: event.target.value })} />
          <datalist id="team-coaches">{coaches.map((coach) => <option key={coach} value={coach} />)}</datalist>
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section aria-label="Registered players">
            <h3 className="mb-2 font-bold text-ui-textPrimary">Tick the players</h3>
            <PeoplePicker people={people} error={peopleError} selected={new Set(members.map(keyOf))} onPick={pick} />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer py-2 font-semibold text-ui-textPrimary">Somebody who is not registered</summary>
              <div className="mt-2 space-y-3">
                <Input label="Name" value={newName} maxLength={120} onChange={(event) => setNewName(event.target.value)} />
                <Input label="Phone (optional)" value={newPhone} maxLength={40} onChange={(event) => setNewPhone(event.target.value)} />
                <Button type="button" size="sm" variant="secondary" onClick={addNew} disabled={!newName.trim()}>Add to team</Button>
              </div>
            </details>
          </section>
          <section aria-label="Players in the team">
            <h3 className="mb-2 font-bold text-ui-textPrimary">In the team ({members.length})</h3>
            {!members.length ? <p className="rounded-lg border border-dashed border-ui-border p-4 text-sm text-ui-textMuted">Nobody yet.</p> : (
              <ul className="max-h-[46vh] divide-y divide-ui-border overflow-y-auto rounded-lg border border-ui-border">
                {members.map((member, index) => (
                  <li key={keyOf(member)} className="flex items-center gap-2 px-3 py-2">
                    <span dir="auto" className="min-w-0 flex-1 text-sm font-semibold text-ui-textPrimary">{member.name}</span>
                    <input aria-label={`Shirt number of ${member.name}`} type="number" min={0} max={999} value={member.number ?? ''} placeholder="No." onChange={(event) => change(index, { number: event.target.value === '' ? null : Number(event.target.value) })} className="control-field !w-20 border-ui-border bg-ui-surface !px-2 text-center text-ui-textPrimary" />
                    <input aria-label={`Position of ${member.name}`} value={member.position} maxLength={40} placeholder="Position" onChange={(event) => change(index, { position: event.target.value })} className="control-field !w-28 border-ui-border bg-ui-surface !px-2 text-ui-textPrimary" />
                    <button type="button" aria-label={`Remove ${member.name}`} onClick={() => setMembers((list) => list.filter((_, at) => at !== index))} className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-ui-textMuted hover:text-ui-danger"><TrashIcon className="h-5 w-5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <Textarea label="Notes (optional)" value={form.notes} maxLength={1000} rows={2} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        {error && <p role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-sm text-ui-danger">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" isLoading={saving} disabled={!form.name.trim()}>Save team</Button></div>
      </form>
    </Modal>
  );
}
