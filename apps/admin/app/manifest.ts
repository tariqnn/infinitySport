import type { MetadataRoute } from 'next';

/** Lets staff add this site to a phone's home screen or a computer's desktop as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Infinity Sports Admin', short_name: 'Infinity Admin', start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
