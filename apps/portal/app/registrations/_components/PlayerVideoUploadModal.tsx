'use client';

import { useEffect, useState } from 'react';
import { Button, Input, Modal } from '../../_components/ui';

type Player = { registrationId: string; playerId: string; name: string; packageName: string; hasViewer: boolean };
type Preview = { recipients: Player[]; missing: Array<{ registrationId: string; name: string; packageName: string }>; revision: string };
type Missing = { registrationId: string; name: string; packageName: string };
type MobilePlayer = { playerId: string; name: string; age: number | null; guardian: string };

export function PlayerVideoUploadModal({ onClose }: { onClose: () => void }) {
  const [scope, setScope] = useState<'package' | 'player'>('package');
  const [target, setTarget] = useState('');
  const [packages, setPackages] = useState<string[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [unmatched, setUnmatched] = useState<Missing[]>([]);
  const [mobilePlayers, setMobilePlayers] = useState<MobilePlayer[]>([]);
  const [linkRegistration, setLinkRegistration] = useState('');
  const [linkPlayer, setLinkPlayer] = useState('');
  const [confirmLink, setConfirmLink] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [description, setDescription] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [results, setResults] = useState<string[]>([]);

  async function loadTargets(signal?: AbortSignal) {
    const response = await fetch('/api/portal/player-videos', { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load mobile app recipients.');
    const data = await response.json();
    setPackages(data.packages || []); setPlayers(data.players || []);
    setUnmatched(Array.isArray(data.unmatched) ? data.unmatched : []); setMobilePlayers(data.mobilePlayers || []);
  }

  useEffect(() => {
    const controller = new AbortController();
    loadTargets(controller.signal)
      .catch(error => { if (error.name !== 'AbortError') setMessage(error.message); });
    return () => controller.abort();
  }, []);

  async function linkRecipient() {
    if (!linkRegistration || !linkPlayer || busy) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/portal/player-videos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'link', registrationId: linkRegistration, playerId: linkPlayer }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not link this player.');
      await loadTargets(); setLinkRegistration(''); setLinkPlayer(''); setConfirmLink(false); setPreview(null);
      setMessage('Mobile player linked. Review recipients again before uploading.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not link this player.'); }
    finally { setBusy(false); }
  }

  function addFiles(incoming: FileList | File[]) {
    const selected = Array.from(incoming);
    if (selected.some(file => !['video/mp4', 'video/quicktime', 'video/webm'].includes(file.type) || file.size > 80 * 1024 * 1024 || file.size === 0)) {
      setMessage('Choose MP4, MOV, or WebM files up to 80 MB each.');
      return;
    }
    setMessage('');
    setFiles(previous => [...previous, ...selected]);
  }

  async function review() {
    if (!target) { setMessage('Choose a package or player.'); return; }
    setBusy(true); setMessage(''); setPreview(null);
    try {
      const query = new URLSearchParams({ scope, target });
      const response = await fetch(`/api/portal/player-videos?${query}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load recipients.');
      setPreview(data);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not load recipients.'); }
    finally { setBusy(false); }
  }

  async function upload() {
    if (!preview || !files.length || !description.trim() || busy) return;
    setBusy(true); setMessage(''); setResults([]);
    let completed = 0;
    try {
      for (const file of files) {
        const body = new FormData();
        body.append('scope', scope); body.append('target', target); body.append('revision', preview.revision);
        body.append('description', description.trim()); body.append('file', file);
        const response = await fetch('/api/portal/player-videos', { method: 'POST', body });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(`${file.name}: ${data.error || 'Upload failed.'}`);
        completed++;
        setResults(previous => [...previous, `${file.name}: sent to ${data.recipients} player(s)${data.withoutViewer ? `; ${data.withoutViewer} have no linked viewer` : ''}.${data.playsEverywhere === false ? ' It may not play on some phones. MP4 is the safest format.' : ''}`]);
      }
      setFiles([]);
      setMessage('Videos uploaded.');
    } catch (error) {
      setFiles(previous => previous.slice(completed));
      setMessage(`${error instanceof Error ? error.message : 'Upload interrupted.'} Check the mobile app before retrying an interrupted upload.`);
      setPreview(null);
    } finally { setBusy(false); }
  }

  return <Modal open onClose={() => { if (!busy) onClose(); }} title="Upload videos to the mobile app" size="xl">
    <div className="space-y-4">
      <p className="text-sm text-ui-textMuted">Choose active registrations, review the exact players, then upload one or more videos.</p>
      <p className="text-xs text-ui-textMuted">Videos use the mobile app's existing storage service. Anyone with a video link can view it, so share links carefully.</p>
      {unmatched.length > 0 && <details className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><summary className="cursor-pointer font-semibold">{unmatched.length} registration(s) need a mobile player link</summary><p className="mt-2">Link only after checking the player and guardian. Registrations without a link are excluded from video sends.</p><div className="mt-2 grid gap-2 sm:grid-cols-2"><label>Registration<select className="mt-1 block w-full rounded-lg border border-ui-border bg-ui-surface p-2" value={linkRegistration} disabled={busy} onChange={e => { setLinkRegistration(e.target.value); setConfirmLink(false); }}><option value="">Choose...</option>{unmatched.map(row => <option key={row.registrationId} value={row.registrationId}>{row.name} — {row.packageName}</option>)}</select></label><label>Mobile player<select className="mt-1 block w-full rounded-lg border border-ui-border bg-ui-surface p-2" value={linkPlayer} disabled={busy} onChange={e => { setLinkPlayer(e.target.value); setConfirmLink(false); }}><option value="">Choose...</option>{mobilePlayers.map(player => <option key={player.playerId} value={player.playerId}>{player.name}{player.age != null ? ` (${player.age})` : ''}{player.guardian ? ` — ${player.guardian}` : ''}</option>)}</select></label></div>{confirmLink ? <div className="mt-3 space-y-2"><p>Confirm that <strong>{unmatched.find(row => row.registrationId === linkRegistration)?.name}</strong> is the same person as <strong>{mobilePlayers.find(player => player.playerId === linkPlayer)?.name}</strong> ({mobilePlayers.find(player => player.playerId === linkPlayer)?.guardian || 'guardian not listed'}). Future videos for this registration will be sent to that player.</p><div className="flex gap-2"><Button type="button" size="sm" isLoading={busy} onClick={() => void linkRecipient()}>Confirm link</Button><Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmLink(false)}>Cancel</Button></div></div> : <div className="mt-3"><Button type="button" size="sm" variant="secondary" disabled={busy || !linkRegistration || !linkPlayer} onClick={() => setConfirmLink(true)}>Review link</Button></div>}</details>}
      {message && <p role="status" className="rounded-lg bg-ui-softBg p-3 text-sm">{message}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">Send to<select className="mt-1 block w-full rounded-lg border border-ui-border bg-ui-surface p-3" value={scope} disabled={busy} onChange={e => { setScope(e.target.value as 'package' | 'player'); setTarget(''); setPreview(null); }}><option value="package">A package</option><option value="player">One player</option></select></label>
        <label className="text-sm font-semibold">{scope === 'package' ? 'Package' : 'Player'}<select className="mt-1 block w-full rounded-lg border border-ui-border bg-ui-surface p-3" value={target} disabled={busy} onChange={e => { setTarget(e.target.value); setPreview(null); }}><option value="">Choose...</option>{scope === 'package' ? packages.map(name => <option key={name} value={name}>{name}</option>) : players.map(player => <option key={player.registrationId} value={player.registrationId}>{player.name} — {player.packageName}</option>)}</select></label>
      </div>
      <Button type="button" variant="secondary" disabled={busy || !target} onClick={() => void review()}>Review recipients</Button>
      {preview && <div className="rounded-lg border border-ui-border p-3 text-sm"><strong>{preview.recipients.length} linked player(s)</strong><div className="mt-2 max-h-36 overflow-auto">{preview.recipients.map(player => <div key={player.registrationId}>{player.name} — {player.packageName}{!player.hasViewer && ' (no linked private viewer; family cannot see the video)'}</div>)}</div>{preview.missing?.length > 0 && <div className="mt-3 text-amber-800"><strong>{preview.missing.length} registration(s) will not receive this video because their mobile player link is missing or ambiguous:</strong><div className="max-h-24 overflow-auto">{preview.missing.map(player => <div key={player.registrationId}>{player.name}</div>)}</div></div>}</div>}
      <Input label="Video description" value={description} maxLength={300} disabled={busy} onChange={e => setDescription(e.target.value)} />
      <label className="block rounded-xl border-2 border-dashed border-ui-border p-6 text-center" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy) addFiles(e.dataTransfer.files); }}>
        <span className="block font-semibold">Drop videos here or choose files</span><span className="text-sm text-ui-textMuted">MP4, MOV, WebM · up to 80 MB each</span>
        <input className="mt-3 block w-full text-sm" type="file" accept="video/mp4,video/quicktime,video/webm" multiple disabled={busy} onChange={e => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
      </label>
      {files.length > 0 && <ul className="max-h-32 overflow-auto text-sm">{files.map((file, index) => <li key={`${file.name}-${index}`} className="flex justify-between gap-3 py-1"><span>{file.name}</span><button type="button" disabled={busy} onClick={() => setFiles(current => current.filter((_, i) => i !== index))}>Remove</button></li>)}</ul>}
      {results.map(result => <p key={result} className="text-sm text-green-700">{result}</p>)}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Close</Button><Button type="button" isLoading={busy} disabled={!preview || preview.recipients.length === 0 || preview.recipients.length > 250 || !files.length || !description.trim()} onClick={() => void upload()}>Upload videos</Button></div>
    </div>
  </Modal>;
}
