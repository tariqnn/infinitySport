import type { MetadataRoute } from 'next';

/** Lets staff add this site to a phone's home screen or a computer's desktop as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Infinity Sports Portal', short_name: 'Infinity Portal', start_url: '/', display: 'standalone', background_color: '#071326', theme_color: '#071326',
    icons: [
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
