import Link from 'next/link';
import { fetchOffers } from '../../lib/apiClient';
import { serverLanguage } from '../../lib/serverLanguage';
import { Page, PageHero } from '../_components/site/PageHero';

export const metadata = {
  title: 'Offers & Memberships'
};

export const dynamic = 'force-dynamic';

type OfferCard = {
  id: string;
  title: string;
  price: string;
  description: string;
  perks: string[];
  badge?: string;
  isFeatured?: boolean;
  isActive: boolean;
  link: string;
};

export default async function OffersPage() {
  const offersData = await fetchOffers();
  
  // Transform API data to match UI structure
  const offers: OfferCard[] = offersData.map((offer) => ({
    id: offer.id,
    title: offer.name,
    price: offer.pricePerMonth === 0 ? 'Custom' : `JD ${offer.pricePerMonth}/mo`,
    description: offer.description || '',
    perks: offer.features || [],
    badge: offer.badge,
    isFeatured: offer.isFeatured,
    isActive: offer.isActive !== false,
    link: offer.link || '/contact',
  })).filter((offer) => offer.isActive);

  const { t } = await serverLanguage();

  return (
    <Page>
      <PageHero small title={t('Pick the plan that fuels you', 'اختر الاشتراك الذي يناسبك')} lead={t('Each offer includes onboarding, assessment, and programming tailored to your goals.', 'يشمل كل اشتراك جلسة تعريف وتقييمًا وبرنامجًا يناسب أهدافك.')} />
      <section className="ip-paper" style={{ paddingTop: '5vh' }}>
        {offers.length > 0 ? (
          <div className="ip-grid">
            {offers.map((offer) => (
              <article key={offer.id}>
                <h2 dir="auto">{offer.title}</h2>
                <strong className="ip-price" style={{ marginTop: '1rem' }}>{offer.price}</strong>
                {offer.badge ? <p dir="auto"><b>{offer.badge}</b></p> : null}
                <p dir="auto">{offer.description}</p>
                <ul>{offer.perks.map((perk) => <li key={perk} dir="auto">{perk}</li>)}</ul>
                <Link href={offer.link} className="ih-button ih-button-dark">{t('Book a call', 'احجز مكالمة')}</Link>
              </article>
            ))}
          </div>
        ) : <p className="ip-note">{t('No offers available at the moment. Please check back soon.', 'لا توجد عروض حاليًا. عد قريبًا.')}</p>}
      </section>
    </Page>
  );
}
