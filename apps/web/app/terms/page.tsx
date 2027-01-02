import { Page, PageHero } from '../_components/site/PageHero';

export const metadata = {
  title: 'Terms of Service',
};

export default function TermsPage() {
  return (
    <Page>
      <PageHero small title="Terms of Service" />
      <section className="ip-paper">
        <div className="ip-text">
        <p>
          By using Infinity Sports services, you agree to provide accurate registration details and follow facility and
          safety rules during sessions, events, and bookings.
        </p>
        <p>
          Program schedules, coaches, facilities, and pricing may be updated when needed. We will communicate major
          changes through official channels.
        </p>
        <p>
          For questions related to terms or service conditions, contact us at{' '}
          <a href="mailto:infinitysportsacademyjo@gmail.com">
            infinitysportsacademyjo@gmail.com
          </a>
          .
        </p>
        </div>
      </section>
    </Page>
  );
}
