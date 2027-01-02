import Link from 'next/link';
import Image from 'next/image';
import { cookies } from 'next/headers';
import { fetchLandingContent } from '../../lib/apiClient';
import { normalizeLanguage, tr, type TranslationKey } from '../../lib/translations';

export const MAP_LINK = 'https://maps.app.goo.gl/25mE3pTSF2pnkLz46?g_st=iw';

const PAGES: [string, TranslationKey][] = [['/sports', 'footer_programs'], ['/events', 'footer_events'], ['/facilities', 'footer_facilities'], ['/coaches', 'footer_coaches'], ['/booking', 'nav_booking']];
const LEGAL: [string, TranslationKey][] = [['/privacy', 'footer_privacy'], ['/terms', 'footer_terms'], ['/contact', 'footer_contact']];

export async function SiteFooter() {
  const { footer } = await fetchLandingContent();
  const lang = normalizeLanguage((await cookies()).get('infinity-language')?.value);
  const saved = (Array.isArray(footer.socialLinks) ? footer.socialLinks : []).filter((one) => one.label && /^https?:\/\//i.test(one.href ?? ''));
  const social = saved.length ? saved : [{ label: 'Instagram', href: 'https://instagram.com/infinity.sports.academy' }];
  // The last part of the address is the account name.
  const account = (href: string) => decodeURIComponent(href.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? '').replace(/^@/, '');
  // Convert phone to international format for tel: link (07 9624 4059 -> +962796244059)
  const phoneHref = typeof footer.phone === 'string' && footer.phone ? footer.phone.replace(/\s+/g, '').replace(/^07/, '+9627') : '+962796244059';
  const email = footer.email || 'infinitysportsacademyjo@gmail.com';

  return (
    <footer className="site-footer">
      <div className="site-footer-top">
        <div>
          <Image src="/infinity-logo-white.png" alt="Infinity Sport Logo" width={404} height={220} sizes="160px" />
          <p>{tr(lang, 'footer_tagline')}</p>
        </div>
        <nav aria-label={tr(lang, 'footer_quick_links')}>{PAGES.map(([href, name]) => <Link key={href} href={href}>{tr(lang, name)}</Link>)}</nav>
        <nav aria-label={tr(lang, 'footer_legal')}>{LEGAL.map(([href, name]) => <Link key={href} href={href}>{tr(lang, name)}</Link>)}</nav>
        <address>
          <a href={`tel:${phoneHref}`} className="site-footer-phone" dir="ltr">{footer.phone || '07 9624 4059'}</a>
          <a href={`mailto:${email}`}>{email}</a>
          <a href={MAP_LINK} target="_blank" rel="noopener noreferrer">{footer.address || 'Shemisani, Princess Alia College'}</a>
          {social.map((one) => <a key={one.href} href={one.href} target="_blank" rel="noopener noreferrer">{one.label.toLowerCase() === 'instagram' ? tr(lang, 'footer_instagram') : one.label}: <bdi>{account(one.href)}</bdi></a>)}
        </address>
      </div>
      <div className="site-footer-end">
        <p>© {new Date().getFullYear()} Infinity Sports. {tr(lang, 'footer_rights')}</p>
        <p>{tr(lang, 'footer_created_by')} <a href="https://www.creativnetworks.com/" target="_blank" rel="noopener noreferrer">Creative Networks</a></p>
      </div>
    </footer>
  );
}
