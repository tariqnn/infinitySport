import type { Metadata } from 'next';
import './globals.css';
import './_components/home/home.css';
import './_components/site/site.css';
import { Archivo, Plus_Jakarta_Sans } from 'next/font/google';
import { Cairo } from 'next/font/google';
import { cookies } from 'next/headers';
import { LanguageProvider } from './_components/LanguageProvider';
import { NavbarWithLanguage } from './_components/NavbarWithLanguage';
import { SiteFooter } from './_components/SiteFooter';
import { normalizeLanguage } from '../lib/translations';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
  preload: true,
  fallback: ['system-ui', 'arial'],
});

/** The wide letters of every title. */
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-wide', display: 'swap' });

const cairo = Cairo({
  subsets: ['arabic'],
  variable: '--font-ar',
  display: 'swap',
  preload: false, // Only load when needed (RTL)
  fallback: ['system-ui', 'arial'],
});


export const metadata: Metadata = {
  title: {
    default: 'Infinity Sports | High-Performance Sports Campus in Jordan',
    template: '%s | Infinity Sports'
  },
  description: 'Infinity Sports operates Jordan’s leading multi-sport campus with elite coaching, facilities, and development programs.',
  keywords: ['Infinity Sports', 'Jordan sports academy', 'High performance training', 'Padel courts Jordan', 'Basketball academy'],
  openGraph: {
    title: 'Infinity Sports — Elevating Jordanian Athletes',
    description:
      'Discover Infinity Sports: high-performance coaching, elite facilities, and corporate partnerships empowering teams across Jordan.',
    url: 'https://infinitysportsjo.com',
    siteName: 'Infinity Sports',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/hero-video-poster.jpg',
        width: 1200,
        height: 630,
        alt: 'Infinity Sports Arena'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Infinity Sports — High-Performance Sports Campus',
    description:
      'Train with national coaches, access world-class facilities, and activate partnerships through Infinity Sports.',
    images: ['/hero-video-poster.jpg']
  },
  metadataBase: new URL('https://infinitysportsjo.com')
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const lang = normalizeLanguage(cookieStore.get('infinity-language')?.value);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  return (
    <html lang={lang} dir={dir} suppressHydrationWarning>
      <body className={`${jakarta.variable} ${archivo.variable} ${cairo.variable} antialiased`}>
        <LanguageProvider initialLanguage={lang}>
          <NavbarWithLanguage />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </LanguageProvider>
      </body>
    </html>
  );
}
