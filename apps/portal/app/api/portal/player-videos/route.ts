import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '../../../../lib/db';
import { getFirestore } from '../../../../lib/firebase-admin';
import { PORTAL_SESSION_COOKIE, verifyPortalSession } from '../../../../lib/authSession';
import { playableVideoUrl } from '../../../../../../lib/mediaStorage';
import { hasSameRequestOrigin } from '../../../../lib/requestOrigin';

export const runtime = 'nodejs';
const MAX_BYTES = 80 * 1024 * 1024;
const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
// The existing Infinity Track mobile app uses this unsigned Cloudinary preset.
const CLOUD_NAME = 'dklxgm9gl';
const UPLOAD_URL = process.env.NODE_ENV !== 'production' && process.env.PORTAL_VIDEO_UPLOAD_URL
  ? process.env.PORTAL_VIDEO_UPLOAD_URL
  : `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`;

type Recipient = { playerId: string; registrationId: string; name: string; packageName: string; viewerIds: string[] };
const unique = (values: unknown[]) => Array.from(new Set(values.filter((v): v is string => typeof v === 'string' && !!v.trim()).map(v => v.trim()))).sort();

function matchesVideoContainer(bytes: Buffer, mime: string): boolean {
  if (bytes.length < 12) return false;
  if (mime === 'video/webm') return bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  const box = bytes.toString('ascii', 4, 8);
  return mime === 'video/mp4' ? box === 'ftyp' : ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(box);
}

async function listTargets() {
  const [registrations, players, users, manualLinks] = await Promise.all([
    prisma.packageRegistration.findMany({ where: { status: 'ACTIVE', isFrozen: false }, select: { id: true, customerName: true, packageName: true } }),
    getFirestore().collection('players').get(),
    getFirestore().collection('users').get(),
    getFirestore().collection('portalVideoRecipientLinks').get(),
  ]);
  const playersById = new Map(players.docs.map(doc => [doc.id, doc]));
  const explicitLinks = new Map(manualLinks.docs.map(doc => [doc.id, String(doc.data().playerId || '').trim()]));
  const byRegistration = new Map<string, typeof players.docs>();
  for (const doc of players.docs) {
    const data = doc.data();
    const sync = data.portalSync && typeof data.portalSync === 'object' ? data.portalSync : {};
    for (const id of unique([data.portalRegistrationId, sync.registrationId])) {
      byRegistration.set(id, [...(byRegistration.get(id) || []), doc]);
    }
  }
  const linked = new Map<string, string[]>();
  const sharedGuestIds = new Set(users.docs.filter(user => String(user.data().role || '').toLowerCase() === 'guest').map(user => user.id));
  for (const user of users.docs) {
    const data = user.data();
    // The mobile app can use a shared guest identity. It cannot safely be
    // granted access to an individual player's private video.
    if (sharedGuestIds.has(user.id)) continue;
    for (const playerId of unique([data.playerId, ...(Array.isArray(data.playerIds) ? data.playerIds : [])])) {
      linked.set(playerId, [...(linked.get(playerId) || []), user.id]);
    }
  }
  const recipients: Recipient[] = [];
  const unmatched: Array<{ registrationId: string; name: string; packageName: string }> = [];
  for (const registration of registrations) {
    const explicitlyLinked = explicitLinks.get(registration.id);
    const linkedPlayer = explicitlyLinked ? playersById.get(explicitlyLinked) : undefined;
    const matched = explicitlyLinked ? (linkedPlayer ? [linkedPlayer] : []) : (byRegistration.get(registration.id) || []);
    if (matched.length !== 1) { unmatched.push({ registrationId: registration.id, name: registration.customerName, packageName: registration.packageName }); continue; }
    const player = matched[0];
    const data = player.data();
    recipients.push({ playerId: player.id, registrationId: registration.id, name: registration.customerName, packageName: registration.packageName,
      viewerIds: unique([data.parentId, ...(Array.isArray(data.guardianIds) ? data.guardianIds : []), ...(linked.get(player.id) || [])]).filter(id => !sharedGuestIds.has(id)) });
  }
  const userById = new Map(users.docs.map(user => [user.id, user.data()]));
  const mobilePlayers = players.docs.map(player => {
    const data = player.data();
    const owner = userById.get(String(data.parentId || ''));
    return { playerId: player.id, name: String(data.name || 'Unnamed player'), age: typeof data.age === 'number' ? data.age : null,
      guardian: String(owner?.email || owner?.name || '').trim() };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { recipients, unmatched, mobilePlayers };
}

function selectTargets(recipients: Recipient[], scope: string, target: string) {
  return recipients.filter(r => scope === 'package' ? r.packageName === target : scope === 'player' && r.registrationId === target)
    .sort((a, b) => a.playerId.localeCompare(b.playerId));
}

function revision(recipients: Recipient[], missing: Array<{ registrationId: string }>) {
  return createHash('sha256').update(JSON.stringify({ recipients: recipients.map(({ playerId, registrationId, viewerIds }) => ({ playerId, registrationId, viewerIds })), missing: missing.map(r => r.registrationId).sort() })).digest('hex');
}

export async function GET(request: NextRequest) {
  if (!(await verifyPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return NextResponse.json({ error: 'Authentication required', message: 'Please sign in again.' }, { status: 401 });
  try {
    if (request.nextUrl.searchParams.get('storageCheck') === '1') {
      return NextResponse.json({ configured: true, provider: 'cloudinary' });
    }
    const { recipients, unmatched, mobilePlayers } = await listTargets();
    const scope = request.nextUrl.searchParams.get('scope');
    const target = request.nextUrl.searchParams.get('target');
    if (scope && target) {
      const selected = selectTargets(recipients, scope, target);
      const missing = unmatched.filter(r => scope === 'package' ? r.packageName === target : r.registrationId === target);
      return NextResponse.json({ recipients: selected.map(({ viewerIds, ...r }) => ({ ...r, hasViewer: viewerIds.length > 0 })), missing, revision: revision(selected, missing) });
    }
    return NextResponse.json({ packages: unique([...recipients.map(r => r.packageName), ...unmatched.map(r => r.packageName)]), players: recipients.map(({ viewerIds, ...r }) => ({ ...r, hasViewer: viewerIds.length > 0 })), unmatched, mobilePlayers });
  } catch (error) {
    console.error('[player-videos] targets failed', error);
    return NextResponse.json({ error: 'Could not load mobile app recipients.' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await verifyPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return NextResponse.json({ error: 'Authentication required', message: 'Please sign in again.' }, { status: 401 });
  if (!hasSameRequestOrigin(request)) return NextResponse.json({ error: 'Request rejected.' }, { status: 403 });
  if ((request.headers.get('content-type') || '').startsWith('application/json')) {
    try {
      const body = await request.json();
      const registrationId = String(body.registrationId || '').trim();
      const playerId = String(body.playerId || '').trim();
      if (body.action !== 'link' || !registrationId || !playerId || registrationId.includes('/') || playerId.includes('/')) return NextResponse.json({ error: 'Select a registration and mobile player.' }, { status: 400 });
      const [targets, player] = await Promise.all([listTargets(), getFirestore().collection('players').doc(playerId).get()]);
      if (!player.exists || !targets.unmatched.some(item => item.registrationId === registrationId)) return NextResponse.json({ error: 'The registration or player changed. Refresh and review again.' }, { status: 409 });
      await getFirestore().collection('portalVideoRecipientLinks').doc(registrationId).create({ registrationId, playerId, linkedAt: new Date(), source: 'portal' });
      return NextResponse.json({ ok: true });
    } catch (error: any) {
      if (error?.code === 6 || error?.code === 'already-exists') return NextResponse.json({ error: 'This registration was linked by someone else. Refresh and review.' }, { status: 409 });
      console.error('[player-videos] link failed', error);
      return NextResponse.json({ error: 'Could not link the mobile player.' }, { status: 500 });
    }
  }
  try {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > MAX_BYTES + 1024 * 1024) return NextResponse.json({ error: 'Video exceeds the 80 MB limit.' }, { status: 413 });
    const data = await request.formData();
    const file = data.get('file');
    const scope = String(data.get('scope') || '');
    const target = String(data.get('target') || '').trim();
    const expectedRevision = String(data.get('revision') || '');
    const description = String(data.get('description') || '').trim().slice(0, 300);
    if (!(file instanceof File) || !VIDEO_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_BYTES || !description || !target || !['package', 'player'].includes(scope)) {
      return NextResponse.json({ error: 'Choose an MP4, MOV, or WebM video up to 80 MB, recipients, and a description.' }, { status: 400 });
    }
    const { recipients, unmatched } = await listTargets();
    const selected = selectTargets(recipients, scope, target);
    const missing = unmatched.filter(r => scope === 'package' ? r.packageName === target : r.registrationId === target);
    if (!selected.length || selected.length > 250 || revision(selected, missing) !== expectedRevision) {
      return NextResponse.json({ error: 'Recipients changed or are unavailable. Review the recipient list again.' }, { status: 409 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesVideoContainer(bytes, file.type)) return NextResponse.json({ error: 'The selected file is not a valid video container.' }, { status: 400 });
    const id = randomUUID();
    const upload = new FormData();
    upload.set('upload_preset', 'INFINITY');
    upload.set('folder', 'infinity-track/videos/portal');
    upload.set('public_id', id);
    upload.set('file', new Blob([bytes], { type: file.type }), file.name);
    const response = await fetch(UPLOAD_URL, { method: 'POST', body: upload, signal: AbortSignal.timeout(10 * 60_000) });
    const result = await response.json();
    const url = String(result.secure_url || '');
    if (!response.ok || !url.startsWith(`https://res.cloudinary.com/${CLOUD_NAME}/video/upload/`)) {
      console.error('[player-videos] Cloudinary upload failed', response.status, result.error?.message);
      return NextResponse.json({ error: 'Video storage rejected the upload. Check the video and try again.' }, { status: 502 });
    }
    const playable = await playableVideoUrl(url, String(result.video?.codec || ''));
    const batch = getFirestore().batch();
    const references: FirebaseFirestore.DocumentReference[] = [];
    const createdAt = new Date();
    for (const recipient of selected) {
      const ref = getFirestore().collection('videos').doc();
      references.push(ref);
      batch.create(ref, { id: ref.id, playerId: recipient.playerId, videoUrl: playable.url, description, uploadedAt: createdAt,
        section: 'uncategorized', skill: '', category: 'other', tags: ['portal-upload'], viewerIds: recipient.viewerIds,
        portalUploadId: id, portalRegistrationId: recipient.registrationId });
    }
    // A timeout can occur after Firestore has committed. Verify the result to
    // avoid reporting a failure when the mobile records already exist.
    try {
      await batch.commit();
    } catch (error) {
      try {
        const snapshots = await getFirestore().getAll(...references);
        const written = snapshots.filter(snapshot => snapshot.exists && snapshot.get('portalUploadId') === id).length;
        if (written !== references.length) {
          throw error;
        }
      } catch (verificationError) {
        if (verificationError === error) throw error;
        console.error('[player-videos] commit outcome could not be verified', verificationError);
        throw error;
      }
    }
    return NextResponse.json({ ok: true, recipients: selected.length, withoutViewer: selected.filter(r => !r.viewerIds.length).length, unmatched: missing.length, playsEverywhere: playable.playsEverywhere });
  } catch (error) {
    console.error('[player-videos] upload failed', error);
    return NextResponse.json({ error: 'Video upload could not be confirmed. Check the app before retrying.' }, { status: 500 });
  }
}
