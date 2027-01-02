import { cookies } from 'next/headers';
import { Page, PageHero } from '../_components/site/PageHero';
import { normalizeLanguage, tr } from '../../lib/translations';
import { BookingForm } from './BookingForm';

export const metadata = {
  title: 'Book a Court',
  description: 'Book a court at Infinity Sport. Choose your preferred court and time slot.'
};

export default async function BookingPage() {
  const lang = normalizeLanguage((await cookies()).get('infinity-language')?.value);
  return (
    <Page>
      <PageHero small title={tr(lang, 'booking_title')} lead={tr(lang, 'booking_subtitle')} />
      <section className="ip-paper"><BookingForm /></section>
    </Page>
  );
}
