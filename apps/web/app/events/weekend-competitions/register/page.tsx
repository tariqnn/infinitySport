import { CampHero } from '../../../_components/site/CampHero';
import { Page } from '../../../_components/site/PageHero';
import { CompetitionRegistrationForm } from './CompetitionRegistrationForm';

export const metadata = {
  title: 'Weekend Competitions Registration',
};

export default function WeekendCompetitionsRegisterPage() {
  return (
    <Page>
      <CampHero
        title="Weekend basketball competitions"
        lead="Choose the competition first, then the form changes for that format. Team events require 3 players minimum. Individual contests only need player details."
        location="Infinity Sports"
        imageUrl="/1.jpeg"
      />
      <section className="ip-paper">
        <div className="ip-form ip-form-wide" style={{ maxWidth: '52rem' }}><CompetitionRegistrationForm /></div>
      </section>
    </Page>
  );
}
