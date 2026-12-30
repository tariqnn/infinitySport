import { getFirebaseMessaging, getFirestore } from './firebase-admin';

const GONE = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

type PhoneMessage = { tag: string; title: string; body: string; data: Record<string, string>; viewerIds: string[] };

/**
 * Sends a phone notification straight from the portal, so it does not depend on Cloud Functions.
 * The document it belongs to carries `pushedBy: 'portal'`, which tells `onAnnouncementCreated`
 * and `onVideoCreated` not to send it a second time.
 * Returns how many phones Google accepted.
 */
export async function pushToPhones({ tag, title, body, data, viewerIds }: PhoneMessage) {
  const db = getFirestore();
  const owners = new Map<string, FirebaseFirestore.DocumentReference>();
  for (let i = 0; i < viewerIds.length; i += 300) {
    const users = await db.getAll(...viewerIds.slice(i, i + 300).map((uid) => db.collection('users').doc(uid)), { fieldMask: ['fcmToken'] });
    for (const user of users) {
      const token = user.get('fcmToken');
      if (typeof token === 'string' && token.trim()) owners.set(token.trim(), user.ref);
    }
  }
  const tokens = Array.from(owners.keys());
  let accepted = 0;
  const refused: Record<string, number> = {};
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const result = await getFirebaseMessaging().sendEachForMulticast({
      tokens: chunk,
      notification: { title, body: body.slice(0, 180) },
      data,
      android: { priority: 'high', notification: { channelId: 'fcm_push', tag, defaultSound: true, defaultVibrateTimings: true } },
      apns: { headers: { 'apns-collapse-id': tag }, payload: { aps: { sound: 'default' } } },
    });
    accepted += result.successCount;
    for (const [n, response] of result.responses.entries()) {
      if (response.success) continue;
      const code = response.error?.code ?? 'unknown';
      refused[code] = (refused[code] ?? 0) + 1;
      // The app was removed from that phone: forget the address so the counts stay true.
      if (GONE.includes(code)) await owners.get(chunk[n])?.update({ fcmToken: '' }).catch(() => undefined);
    }
  }
  console.info(`[notifications] ${accepted} of ${tokens.length} phones accepted`, refused);
  return accepted;
}

/** The message is already saved when this runs, so a problem at Google must never look like a failed save. */
export const pushSafely = (message: PhoneMessage) => pushToPhones(message).catch((error) => {
  console.error('[notifications] phones not reached', error);
  return 0;
});
