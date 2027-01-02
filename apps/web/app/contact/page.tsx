import { cookies } from 'next/headers';
import { fetchLandingContent } from '../../lib/apiClient';
import { normalizeLanguage } from '../../lib/translations';
import { ContactForm } from '../_components/home/ContactForm';
import { MAP_LINK } from '../_components/SiteFooter';
import { Page, PageHero } from '../_components/site/PageHero';
import Map from './Map';

export const metadata = {
  title: 'Contact'
};

export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const { footer } = await fetchLandingContent();
  const arabic = normalizeLanguage((await cookies()).get('infinity-language')?.value) === 'ar';
  const t = (en: string, ar: string) => (arabic ? ar : en);
  const phone = footer.phone || '07 9624 4059', email = footer.email || 'infinitysportsacademyjo@gmail.com';
  return (
    <Page>
      <PageHero small title={t('Come and see it', 'تعال وشاهد بنفسك')} lead={t('Tell us who plays and we will find the right group. Teams, companies and partners are welcome too.', 'أخبرنا من سيلعب وسنجد المجموعة المناسبة. نرحب أيضًا بالفرق والشركات والشركاء.')} />
      <section className="ip-paper ip-contact">
        <ContactForm askPhone />
        <div>
          <dl className="ip-reach">
            <div><dt>{t('Phone', 'الهاتف')}</dt><dd><a className="ip-call" href={`tel:${phone.replace(/\s+/g, '').replace(/^07/, '+9627')}`} dir="ltr">{phone}</a></dd></div>
            <div><dt>{t('Email', 'البريد الإلكتروني')}</dt><dd><a href={`mailto:${email}`}>{email}</a></dd></div>
            <div><dt>{t('Hours', 'ساعات العمل')}</dt><dd>{t('Sunday – Thursday, 7:00 AM – 10:00 PM', 'الأحد – الخميس، 7:00 صباحًا – 10:00 مساءً')}</dd></div>
            <div><dt>{t('Visit us', 'زورونا')}</dt><dd><a href={MAP_LINK} target="_blank" rel="noopener noreferrer">{footer.address || 'Shemisani, Princess Alia College'}</a></dd></div>
          </dl>
          <div className="ip-map"><Map /></div>
        </div>
      </section>
    </Page>
  );
}
