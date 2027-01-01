'use client';

import { useEffect, useMemo, useState } from 'react';
import { Modal, Input, Select, Button } from '../../_components/ui';
import {
  packageRegistrationsApi,
  packagesApi,
  type MonthAction,
  type MonthResult,
  type PackageOption,
  type PackageRegistrationRow,
  type RunningMonth,
} from '../../../lib/portalApi';
import { isWaitingToStart } from '../../../lib/registrationPeriod';
import { addDurationMonthsToDateInput } from './packageDefaults';

const BATCH = 10;

export type ChangeMonthsMode = 'start' | 'history';

function todayInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function niceDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function players(count: number) {
  return `${count} player${count === 1 ? '' : 's'}`;
}

const RUNNING_CHOICES: Array<{ value: RunningMonth; title: string; text: string }> = [
  { value: 'move', title: 'Move them to this date, keep their payment', text: 'For someone who already paid but did not come. Paid stays paid.' },
  { value: 'new', title: 'Start a new month for them', text: 'The old month goes to their history and the new one is not paid yet.' },
  { value: 'skip', title: 'Leave them as they are', text: 'They keep their old dates.' },
];

function shortDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'no date';
}

function hasEnded(row: PackageRegistrationRow) {
  return row.status !== 'ACTIVE' || (row.periodEndsAt != null && new Date(row.periodEndsAt).getTime() <= Date.now());
}

/** Keeps a copy of the numbers on this computer before anything is moved. */
function saveCopy(rows: PackageRegistrationRow[], what: 'history' | 'start') {
  const url = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `players-before-${what}-${todayInput()}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ChangeMonthsModal({
  mode,
  rows,
  packages,
  onClose,
  onChanged,
}: {
  mode: ChangeMonthsMode | null;
  rows: PackageRegistrationRow[];
  packages: PackageOption[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [startsAt, setStartsAt] = useState(todayInput);
  const [months, setMonths] = useState('1');
  const [packagesByMonth, setPackagesByMonth] = useState(true);
  const [leaveFrozen, setLeaveFrozen] = useState(false);
  const [runningChoice, setRunningChoice] = useState<RunningMonth | null>(null);
  const [checked, setChecked] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [results, setResults] = useState<MonthResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    setStartsAt(todayInput());
    setMonths('1');
    setPackagesByMonth(true);
    setLeaveFrozen(false);
    setRunningChoice(null);
    setChecked(false);
    setProgress(null);
    setResults(null);
    setError(null);
  }, [mode]);

  const groups = useMemo(() => {
    const open = rows.filter((row) => row.status !== 'CANCELLED');
    const waiting = open.filter(isWaitingToStart);
    const frozen = open.filter((row) => row.isFrozen && !isWaitingToStart(row));
    const running = open.filter((row) => !row.isFrozen && row.cycleStartedAt && !hasEnded(row));
    const toStart = open.filter((row) => !row.isFrozen && (!row.cycleStartedAt || hasEnded(row)));
    return { cancelled: rows.length - open.length, waiting, frozen, running, toStart, toHistory: open.filter((row) => !isWaitingToStart(row)) };
  }, [rows]);

  const oldPackages = useMemo(() => {
    const used = new Set(rows.map((row) => row.packageName));
    return packages.filter((pkg) => used.has(pkg.name) && pkg.trackingType !== 'DAYS');
  }, [packages, rows]);

  const sameStart = groups.running.filter((row) => row.cycleStartedAt?.slice(0, 10) === startsAt);
  const otherStart = groups.running.filter((row) => row.cycleStartedAt?.slice(0, 10) !== startsAt);
  const changeRunning = otherStart.length > 0 && (runningChoice === 'move' || runningChoice === 'new');

  const busy = progress !== null && !results;
  const targets = mode === 'start'
    ? [...groups.toStart, ...(changeRunning ? otherStart : [])]
    : groups.toHistory.filter((row) => !(leaveFrozen && row.isFrozen));

  async function run(list: PackageRegistrationRow[], action: MonthAction) {
    setError(null);
    setResults(null);
    setProgress(0);
    const all: MonthResult[] = [];
    try {
      if (action.action === 'to-history') {
        saveCopy(list, 'history');
        if (packagesByMonth) {
          for (const pkg of oldPackages) await packagesApi.update(pkg.id, { trackingType: 'DAYS' });
        }
      }
      if (action.action === 'start' && changeRunning) saveCopy(list, 'start');
      for (let index = 0; index < list.length; index += BATCH) {
        const batch = list.slice(index, index + BATCH);
        const answer = await packageRegistrationsApi.changeMonths(batch.map((row) => row.id), action);
        all.push(...answer.results);
        setProgress(all.length);
      }
      setResults(all);
    } catch (problem) {
      setProgress(null);
      setError(
        `${problem instanceof Error ? problem.message : 'The connection stopped.'} ${players(all.filter((item) => item.outcome === 'done').length)} finished before it stopped. Running it again is safe: finished players are skipped.`,
      );
    } finally {
      onChanged();
    }
  }

  const done = results?.filter((item) => item.outcome === 'done') ?? [];
  const notDone = results?.filter((item) => item.outcome !== 'done') ?? [];
  const lengthText = months === 'own' ? "each player's own number of months" : `${months} month${months === '1' ? '' : 's'}`;

  return (
    <Modal
      open={mode !== null}
      onClose={busy ? () => undefined : onClose}
      title={mode === 'history' ? 'Move to history and set to zero' : 'Start the month'}
      description={
        mode === 'history'
          ? "Everything these players have now is saved in their history. They stay at zero until you start their month."
          : 'The countdown starts for the selected players and goes down every day.'
      }
      size="lg"
    >
      <div className="space-y-4 text-sm text-ui-textPrimary">
        {error && <div role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-ui-danger">{error}</div>}

        {results ? (
          <>
            <p role="status" className="rounded-lg bg-ui-success/10 p-3 font-semibold text-ui-success">
              {mode === 'history' ? `${players(done.length)} moved to history and set to zero.` : `${players(done.length)} started.`}
            </p>
            {notDone.length > 0 && (
              <div className="rounded-lg border border-ui-border p-3">
                <p className="font-semibold">{players(notDone.length)} not changed</p>
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-ui-textMuted">
                  {notDone.map((item) => <li key={item.id}>{item.name || 'Unknown player'}: {item.reason}</li>)}
                </ul>
              </div>
            )}
            <div className="flex justify-end"><Button type="button" onClick={onClose}>Done</Button></div>
          </>
        ) : (
          <>
            {mode === 'start' ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Start date" type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} disabled={busy} />
                  <Select label="Length" value={months} onChange={(event) => setMonths(event.target.value)} disabled={busy}>
                    {[1, 2, 3, 6, 12].map((count) => <option key={count} value={count}>{count} month{count === 1 ? '' : 's'}</option>)}
                    <option value="own">Each player's own length</option>
                  </Select>
                </div>
                <ul className="space-y-1 rounded-lg border border-ui-border p-3">
                  <li><strong>{targets.length}</strong> will start{startsAt && months !== 'own' ? `, from ${niceDate(startsAt)} to ${niceDate(addDurationMonthsToDateInput(startsAt, Number(months)))}` : ''}</li>
                  {sameStart.length > 0 && <li className="text-ui-textMuted">{sameStart.length} already started on this date</li>}
                  {groups.frozen.length > 0 && <li className="text-ui-textMuted">{groups.frozen.length} frozen, unfreeze them first</li>}
                  {groups.cancelled > 0 && <li className="text-ui-textMuted">{groups.cancelled} cancelled, skipped</li>}
                </ul>
                {otherStart.length > 0 && (
                  <fieldset className="rounded-lg border border-ui-warning p-3" disabled={busy}>
                    <legend className="px-1 font-semibold">{players(otherStart.length)} still {otherStart.length === 1 ? 'has' : 'have'} days left from the old month. What should happen?</legend>
                    <ul className="mb-3 max-h-32 space-y-1 overflow-y-auto text-ui-textMuted">
                      {otherStart.map((row) => (
                        <li key={row.id}>{row.customerName}: {shortDate(row.cycleStartedAt)} to {shortDate(row.periodEndsAt)}</li>
                      ))}
                    </ul>
                    <div className="space-y-2">
                      {RUNNING_CHOICES.map((choice) => (
                        <label key={choice.value} className="flex items-start gap-2">
                          <input type="radio" name="running-month" className="mt-1" checked={runningChoice === choice.value} onChange={() => setRunningChoice(choice.value)} />
                          <span><span className="font-semibold">{choice.title}</span><span className="block text-ui-textMuted">{choice.text}</span></span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <p className="text-ui-textMuted">Players whose month finished get a new unpaid month, and the old one goes to their history.</p>
              </>
            ) : (
              <>
                <ul className="space-y-1 rounded-lg border border-ui-border p-3">
                  <li><strong>{targets.length}</strong> will be moved to history and set to zero</li>
                  {groups.running.length > 0 && <li className="text-ui-warning">{groups.running.length} of them still have days left now</li>}
                  {groups.frozen.length > 0 && <li className="text-ui-warning">{groups.frozen.length} frozen</li>}
                  {groups.waiting.length > 0 && <li className="text-ui-textMuted">{groups.waiting.length} already at zero</li>}
                  {groups.cancelled > 0 && <li className="text-ui-textMuted">{groups.cancelled} cancelled, skipped</li>}
                </ul>
                <p className="text-ui-textMuted">Receipts, prices, points and accounts are kept. A copy of the numbers is also saved on this computer.</p>
                {groups.frozen.length > 0 && (
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5" checked={leaveFrozen} onChange={(event) => setLeaveFrozen(event.target.checked)} disabled={busy} />
                    Leave frozen players as they are
                  </label>
                )}
                {oldPackages.length > 0 && (
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5" checked={packagesByMonth} onChange={(event) => setPackagesByMonth(event.target.checked)} disabled={busy} />
                    <span>Count their packages by month from now on ({oldPackages.map((pkg) => pkg.name).join(', ')})</span>
                  </label>
                )}
                <label className="flex items-start gap-2 font-semibold">
                  <input type="checkbox" className="mt-0.5" checked={checked} onChange={(event) => setChecked(event.target.checked)} disabled={busy} />
                  I checked the numbers above
                </label>
              </>
            )}

            {busy && (
              <div role="status">
                <div className="h-2 overflow-hidden rounded-full bg-ui-softBg">
                  <div className="h-full bg-ui-success transition-all" style={{ width: `${targets.length ? ((progress ?? 0) / targets.length) * 100 : 0}%` }} />
                </div>
                <p className="mt-1 text-ui-textMuted">{progress} finished. Keep this page open.</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {mode === 'history' && groups.waiting.length > 0 && (
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => run(groups.waiting, { action: 'put-back' })}>
                    Put back {groups.waiting.length} from history
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
                {mode === 'start' ? (
                  <Button type="button" isLoading={busy} disabled={busy || !startsAt || targets.length === 0 || (otherStart.length > 0 && !runningChoice)} onClick={() => run(targets, { action: 'start', startsAt, months: months === 'own' ? null : Number(months), running: runningChoice ?? 'skip' })}>
                    Start {lengthText} for {targets.length}
                  </Button>
                ) : (
                  <Button type="button" variant="destructive" isLoading={busy} disabled={busy || !checked || targets.length === 0} onClick={() => run(targets, { action: 'to-history', byMonth: packagesByMonth })}>
                    Move {targets.length} to history
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
