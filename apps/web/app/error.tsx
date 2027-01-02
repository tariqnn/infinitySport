'use client';

import { useLanguage } from './_components/LanguageProvider';
import { Page, PageHero } from './_components/site/PageHero';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useLanguage();
  return (
    <Page>
      <PageHero title={t('Something went wrong', 'حدث خطأ ما')} lead={t('Please try again in a moment.', 'يرجى المحاولة مرة أخرى بعد قليل.')}>
        <button type="button" onClick={reset} className="ih-button">{t('Try again', 'حاول مرة أخرى')}</button>
      </PageHero>
    </Page>
  );
}
