'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownTrayIcon, MagnifyingGlassIcon, PlusCircleIcon, UsersIcon } from '@heroicons/react/24/outline';
import { AddToPackageModal, type PersonDetails } from '../_components/AddToPackageModal';
import { Button, Card, CardBody, PageHeader } from '../_components/ui';
import { usePeople } from '../_components/PeoplePicker';
import { teamsApi } from '../../lib/portalApi';
import { findPerson, personKey, plainText, type Team, type TeamMember } from '../../lib/people';
import { downloadStyledWorkbook } from '../../lib/excelExport';
import { TeamModal } from './TeamModal';

const byNumber = (left: TeamMember, right: TeamMember) => (left.number ?? 1000) - (right.number ?? 1000) || left.name.localeCompare(right.name);

export default function TeamsPage() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Team | 'new' | null>(null);
  const [adding, setAdding] = useState<Team | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { people, error: peopleError } = usePeople(true);

  const load = useCallback(async () => {
    setError(null);
    try { setTeams(await teamsApi.list()); } catch (problem) { setError(problem instanceof Error ? problem.message : 'The teams could not be loaded.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  /** A changed phone, age or package shows here by itself. */
  const packagesOf = useCallback((member: TeamMember) => findPerson(people ?? [], member)?.packages ?? [], [people]);
  const details = useCallback((team: Team): PersonDetails[] => team.members.map((member) => {
    const person = findPerson(people ?? [], member);
    return person ?? { key: personKey(member.name, member.phone), name: member.name, phone: member.phone, email: null, age: member.age, packages: [] };
  }), [people]);

  const shown = useMemo(() => {
    const term = plainText(search);
    return (teams ?? []).filter((team) => !term || plainText(`${team.name} ${team.sport} ${team.ageGroup} ${team.coachName} ${team.members.map((member) => member.name).join(' ')}`).includes(term));
  }, [search, teams]);

  async function remove(team: Team) {
    if (!window.confirm(`Delete the team "${team.name}"? The players and their registrations stay.`)) return;
    setDeletingId(team.id); setError(null);
    try { await teamsApi.delete(team.id); await load(); } catch (problem) { setError(problem instanceof Error ? problem.message : 'The team was not deleted.'); } finally { setDeletingId(null); }
  }

  function exportTeams() {
    return downloadStyledWorkbook('teams.xlsx', [{
      name: 'Teams',
      headers: ['Team', 'Sport', 'Age group', 'Coach', 'Shirt', 'Player', 'Age', 'Position', 'Phone', 'Packages'],
      rows: shown.flatMap((team) => [...team.members].sort(byNumber).map((member) => [team.name, team.sport, team.ageGroup, team.coachName, member.number ?? '', member.name, member.age ?? '', member.position, member.phone, packagesOf(member).join(', ')])),
    }]);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teams"
        subtitle="Make a team from players who are already registered."
        actions={<>
          <Button variant="secondary" onClick={() => void exportTeams()} disabled={!shown.some((team) => team.members.length)} leadingIcon={<ArrowDownTrayIcon className="h-4 w-4" />}>Export to Excel</Button>
          <Button onClick={() => setEditing('new')} leadingIcon={<PlusCircleIcon className="h-4 w-4" />}>New team</Button>
        </>}
      />
      {(error || peopleError) && <p role="alert" className="rounded-xl border border-ui-danger/30 bg-ui-danger/10 px-4 py-3 text-sm font-semibold text-ui-danger">{error || peopleError}</p>}
      {teams && teams.length > 0 && (
        <div className="relative max-w-xl">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ui-textMuted" />
          <input type="search" aria-label="Search teams" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Team, player, coach or sport" className="control-field border-ui-border bg-ui-surface !pl-11 text-ui-textPrimary" />
        </div>
      )}
      {!teams && !error && <p className="text-ui-textMuted">Loading teams…</p>}
      {teams && !teams.length && (
        <Card><CardBody className="py-14 text-center"><UsersIcon className="mx-auto h-10 w-10 text-ui-textMuted" /><p className="mt-3 text-lg font-bold text-ui-textPrimary">No teams yet</p><p className="mt-1 text-ui-textMuted">Give the team a name and tick its players.</p><Button className="mt-5" onClick={() => setEditing('new')}>Make the first team</Button></CardBody></Card>
      )}
      {teams && teams.length > 0 && !shown.length && <p className="text-ui-textMuted">No team matches this search.</p>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {shown.map((team) => (
          <Card key={team.id}>
            <CardBody className="flex h-full flex-col p-5">
              <article aria-label={team.name} className="flex flex-1 flex-col">
                <h2 dir="auto" className="text-xl font-extrabold text-ui-textPrimary">{team.name}</h2>
                <p className="mt-1 text-sm text-ui-textMuted">{[team.sport, team.ageGroup, team.coachName && (/^coach\b/i.test(team.coachName) ? team.coachName : `Coach ${team.coachName}`)].filter(Boolean).join(' · ')}</p>
                {team.notes && <p dir="auto" className="mt-2 whitespace-pre-line text-sm text-ui-textMuted">{team.notes}</p>}
                <p className="mt-4 text-sm font-bold text-ui-textPrimary">{team.members.length} player{team.members.length === 1 ? '' : 's'}</p>
                <ul className="mt-2 max-h-72 flex-1 divide-y divide-ui-border overflow-y-auto">
                  {[...team.members].sort(byNumber).map((member) => {
                    const packages = packagesOf(member);
                    return (
                      <li key={personKey(member.name, member.phone)} className="flex items-center gap-3 py-2 text-sm">
                        <span className="w-8 shrink-0 text-center text-base font-extrabold tabular-nums text-brand-primaryBlue">{member.number ?? '–'}</span>
                        <span className="min-w-0 flex-1"><span dir="auto" className="block font-semibold text-ui-textPrimary">{member.name}</span><span className="block truncate text-xs text-ui-textMuted">{[member.position, member.age != null && `Age ${member.age}`, people && (packages.join(', ') || 'No package')].filter(Boolean).join(' · ')}</span></span>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-ui-border pt-4">
                  <Button size="sm" variant="secondary" onClick={() => setEditing(team)}>Edit team</Button>
                  <Button size="sm" variant="secondary" disabled={!team.members.length || !people} onClick={() => setAdding(team)}>Add team to a package</Button>
                  <Button size="sm" variant="secondary" className="ml-auto text-ui-danger" isLoading={deletingId === team.id} onClick={() => void remove(team)}>Delete</Button>
                </div>
              </article>
            </CardBody>
          </Card>
        ))}
      </div>

      <TeamModal team={editing} people={people} peopleError={peopleError} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />
      <AddToPackageModal open={adding !== null} people={adding ? details(adding) : []} onClose={() => setAdding(null)} onChanged={() => void load()} />
    </div>
  );
}
