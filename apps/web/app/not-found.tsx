import Link from 'next/link';
import { serverLanguage } from '../lib/serverLanguage';
import { Page, PageHero } from './_components/site/PageHero';

export default async function NotFound() {
  const { t } = await serverLanguage();
  return (
    <Page>
      <PageHero title={t('Out of bounds', 'خارج الملعب')} lead={t('This page does not exist, or it has moved.', 'هذه الصفحة غير موجودة أو تم نقلها.')}>
        <Link href="/" className="ih-button">{t('Back to home', 'العودة للرئيسية')}</Link>
        <Link href="/booking" className="ih-button ih-button-line">{t('Book a court', 'احجز ملعبًا')}</Link>
      </PageHero>
    </Page>
  );
}
