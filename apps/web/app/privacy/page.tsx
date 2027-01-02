import { Page, PageHero } from '../_components/site/PageHero';

export const metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPage() {
  return (
    <Page>
      <PageHero small title="Privacy Policy" />
      <section className="ip-paper">
        <div className="ip-text">
        <p>
          Infinity Sports collects only the information needed to manage registrations, bookings, and communication
          with members. This may include name, phone number, email, age, and selected program.
        </p>
        <p>
          We use your data to process requests, confirm schedules, provide support, and improve services. We do not
          sell personal data. Access is limited to authorized staff.
        </p>
        <p>
          If you want to update or remove your information, contact us at{' '}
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
