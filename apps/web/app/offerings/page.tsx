import Link from 'next/link';
import { Page, PageHero } from '../_components/site/PageHero';

const pillars = [
  {
    title: 'Performance Coaching',
    description: 'Certified coaches running skill sessions, tactical walkthroughs, and phase-based conditioning for every age bracket.',
    bullets: ['NBA + FIBA inspired systems', 'Weekly progress diagnostics', 'Small group intensives']
  },
  {
    title: 'Wellness & Recovery',
    description: 'Mobility labs, breath-work sessions, and physiotherapy add-ons that keep athletes game-ready.',
    bullets: ['Cryo + compression access', 'Performance nutrition plans', 'On-call physio team']
  },
  {
    title: 'Partnership Activations',
    description: 'Corporate offsites, academy takeovers, and branded tournaments that plug into Infinity\'s ecosystem.',
    bullets: ['Tailored partnership playbooks', 'Content + media support', 'Dedicated success manager']
  }
];

export const metadata = {
  title: 'What We Offer'
};

export default function OfferingsPage() {
  return (
    <Page>
      <PageHero title="The Infinity advantage" lead="From player pipelines to partner labs, we combine facilities, coaching, and analytics into one seamless experience.">
        <Link href="/contact" className="ih-button">Start a conversation</Link>
      </PageHero>
      <section className="ip-paper" style={{ paddingTop: '5vh' }}>
        <div className="ip-grid">
          {pillars.map((pillar) => (
            <article key={pillar.title}>
              <h2>{pillar.title}</h2>
              <p>{pillar.description}</p>
              <ul>{pillar.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>
    </Page>
  );
}
