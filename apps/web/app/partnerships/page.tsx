import Link from 'next/link';
import { getIntroContent } from '@infinity/mock-api';
import { Page, PageHero } from '../_components/site/PageHero';

export const metadata = {
  title: 'Partnerships & Sponsorships'
};

const benefits = [
  {
    title: 'Brand immersion',
    description: 'Activate your brand within Infinity Arena with LED placements, branded lockers, and athlete storytelling studios.'
  },
  {
    title: 'Community development',
    description: 'Sponsor scholarships, youth development clinics, and community outreach initiatives across Jordan.'
  },
  {
    title: 'Corporate wellness',
    description: 'Unlock private padel leagues, coaching retreats, and performance workshops tailored to corporate teams.'
  }
];

const partnerTiers = [
  {
    tier: 'Elite Partner',
    investment: 'Starting JOD 45K / year',
    points: [
      'Naming rights for flagship facility zone',
      'Dedicated scholarship program',
      'Integrated content production package'
    ]
  },
  {
    tier: 'Performance Partner',
    investment: 'Starting JOD 25K / year',
    points: [
      'Co-branded seasonal competitions',
      'Corporate wellness experiences',
      'Quarterly analytics reporting'
    ]
  },
  {
    tier: 'Community Partner',
    investment: 'Starting JOD 10K / year',
    points: [
      'Community outreach activations',
      'Grassroots program sponsorship',
      'Media amplification across channels'
    ]
  }
];

export default async function PartnershipsPage() {
  const intro = await getIntroContent();

  return (
    <Page>
      <PageHero title="Invest in Jordan’s next generation of athletes" lead="Infinity Sports partners with market leaders to accelerate athlete development, community impact, and innovative sports experiences.">
        <Link href="/contact" className="ih-button">Submit partnership brief</Link>
      </PageHero>
      <section className="ip-paper" style={{ paddingTop: '5vh' }}>
        <div className="ip-grid">{benefits.map((benefit) => <article key={benefit.title}><h3>{benefit.title}</h3><p>{benefit.description}</p></article>)}</div>
      </section>
      <section className="ip-night">
        <h2 className="ih-title">Co-create with Infinity Sports</h2>
        <p className="ip-note">Our partnerships team co-designs campaigns, branded events, and scholarship pathways aligned with your objectives.</p>
        <div className="ip-grid">
          {partnerTiers.map((tier) => (
            <article key={tier.tier}>
              <h3>{tier.tier}</h3>
              <p><b>{tier.investment}</b></p>
              <ul>{tier.points.map((point) => <li key={point}>{point}</li>)}</ul>
              <Link href="/contact" className="ih-button ih-button-line">Schedule strategy call</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="ip-paper">
        <h2 className="ih-title">Recent partner collaborations</h2>
        <div className="ip-grid">{intro.highlights.map((highlight) => <article key={highlight.title}><h3>{highlight.title}</h3><p>{highlight.description}</p></article>)}</div>
      </section>
      <section className="ip-ask">
        <h2 className="ih-title">Partner with Infinity Sports</h2>
        <p>Share your objectives and our partnerships team will prepare a tailored roadmap within 72 hours.</p>
        <div className="ih-actions">
          <Link href="/contact" className="ih-button">Submit partnership brief</Link>
          <a href="mailto:partners@infinitysports.jo" className="ih-button ih-button-line">partners@infinitysports.jo</a>
        </div>
      </section>
    </Page>
  );
}
