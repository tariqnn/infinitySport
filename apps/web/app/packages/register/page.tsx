import { Suspense } from 'react';
import Link from 'next/link';
import { fetchPackages } from '../../../lib/apiClient';
import { serverLanguage } from '../../../lib/serverLanguage';
import { Page, PageHero } from '../../_components/site/PageHero';
import { PackageRegisterForm } from './PackageRegisterForm';

export const metadata = {
  title: 'Register for a Package',
};

export const dynamic = 'force-dynamic';

export default async function PackageRegisterPage() {
  const options = [...new Set((await fetchPackages()).map((item) => item.name))];
  const { t } = await serverLanguage();
  return (
    <Page>
      <PageHero small title={t('Register now', 'سجّل الآن')} lead={t('Choose a program and leave your details. We will contact you to confirm.', 'اختر البرنامج واترك بياناتك، وسنتواصل معك للتأكيد.')}>
        <Link href="/sports" className="ih-button ih-button-line">{t('All programs', 'كل البرامج')}</Link>
      </PageHero>
      <section className="ip-paper">
        <div className="ip-form ip-form-wide" style={{ maxWidth: '44rem' }}>
          <Suspense fallback={<div className="ip-card" style={{ height: 420 }} />}>
            <PackageRegisterForm options={options} />
          </Suspense>
        </div>
      </section>
    </Page>
  );
}
