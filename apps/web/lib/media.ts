/** Photos and videos added in the admin live here. This service can make smaller copies when the address asks for it. */
const UPLOADS = 'https://res.cloudinary.com/dklxgm9gl/';
const uploaded = (url: string, kind: 'image' | 'video') => url.startsWith(`${UPLOADS}${kind}/upload/`);

/** True when next/image may resize this picture (see images.remotePatterns in next.config.ts). */
export const canResize = (url: string) => (url.startsWith('/') && !url.startsWith('//') && !url.endsWith('.svg')) || uploaded(url, 'image');

/** Addresses to try in order. The smaller copy can be missing for very long videos, so the original always comes last. */
export function videoSources(url: string, phone: boolean): string[] {
  if (url === '/main-video.mp4') return [phone ? '/hero-video-phone.mp4' : '/hero-video.mp4', url];
  if (!uploaded(url, 'video')) return [url];
  const small = `${UPLOADS}video/upload/c_limit,w_${phone ? 720 : 1600},h_${phone ? 1280 : 1600},vc_h264,q_auto:eco,ac_none/`;
  return [url.replace(`${UPLOADS}video/upload/`, small).replace(/\.\w+$/, '.mp4'), url];
}

export const isVideo = (url: string) => /\.(mp4|webm|ogg|mov|m4v)(?:[?#]|$)/i.test(url) || uploaded(url, 'video');

/** The first moment of an uploaded video, as a picture. */
export const videoStill = (url: string) => uploaded(url, 'video') ? url.replace(`${UPLOADS}video/upload/`, `${UPLOADS}video/upload/so_0,c_limit,w_900,q_auto/`).replace(/\.\w+$/, '.jpg') : undefined;

/** The picture shown until the video plays: the one chosen in the admin, or the first moment of the video. */
export function heroPicture(image: string | undefined, video: string): string {
  const chosen = image?.trim();
  if (chosen && chosen !== '/hero-basketball.jpg') return chosen;
  if (video === '/main-video.mp4') return '/hero-video-poster.jpg';
  // Asked for as a picture, the upload service answers with the first frame.
  return uploaded(video, 'video') ? video.replace(`${UPLOADS}video/upload/`, `${UPLOADS}video/upload/so_0,c_limit,w_1600,q_auto/`).replace(/\.\w+$/, '.jpg') : '/hero-basketball.jpg';
}
