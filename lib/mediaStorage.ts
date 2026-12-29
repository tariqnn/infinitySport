// Photos and videos that anyone may see (website, shop, mobile app) go to the
// storage account that the Infinity mobile app already uses. Files saved next to
// the app itself are not served by Next.js and disappear with the next deployment.
const CLOUD_NAME = 'dklxgm9gl';
const UPLOAD_PRESET = 'INFINITY';

/** Stores a public photo or video and returns its address. */
export async function storePublicMedia(bytes: Uint8Array<ArrayBuffer>, mimeType: string, fileName: string, folder: string): Promise<string> {
  const kind = mimeType.startsWith('video/') ? 'video' : 'image';
  const body = new FormData();
  body.set('upload_preset', UPLOAD_PRESET);
  body.set('folder', `infinity-track/${folder}`);
  body.set('file', new Blob([bytes], { type: mimeType }), fileName || kind);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${kind}/upload`, { method: 'POST', body, signal: AbortSignal.timeout(5 * 60_000) });
  const result = await response.json().catch(() => ({})) as { secure_url?: string; video?: { codec?: string }; error?: { message?: string } };
  const url = String(result.secure_url || '');
  if (!response.ok || !url.startsWith(`https://res.cloudinary.com/${CLOUD_NAME}/${kind}/upload/`)) {
    console.error('[media-storage] upload refused', response.status, result.error?.message);
    throw new Error('The file could not be stored. Try another photo or video.');
  }
  return kind === 'video' ? (await playableVideoUrl(url, String(result.video?.codec || ''))).url : url.replace(/\.(heic|heif|tiff?)$/i, '.jpg'); // browsers cannot show those, so the photo is served as JPG
}

/**
 * iPhones cannot play WebM, and many Android phones cannot play the iPhone
 * camera format (HEVC). Those videos are served as standard MP4 (H.264).
 * The converted link is only used after it has been seen to work.
 */
export async function playableVideoUrl(url: string, codec: string): Promise<{ url: string; playsEverywhere: boolean }> {
  if (codec === 'h264') return { url, playsEverywhere: true };
  const converted = url.replace('/video/upload/', '/video/upload/vc_h264,ac_aac/').replace(/\.[a-z0-9]+$/i, '.mp4');
  const deadline = Date.now() + 40_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(converted, { method: 'HEAD', signal: AbortSignal.timeout(Math.max(1_000, deadline - Date.now())) });
      if (response.ok) return { url: converted, playsEverywhere: true };
      // 423 means that the conversion is still running.
      if (response.status !== 423) break;
    } catch { break; }
    await new Promise(resolve => setTimeout(resolve, 2_000));
  }
  console.warn('[media-storage] conversion not available, original kept', codec);
  return { url, playsEverywhere: false };
}
