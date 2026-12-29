import { PageHero } from '../../_components/PageHero';
import { OffersManager } from './OffersManager';

export const metadata = { title: 'Offers' };

export default function Page() {
  return <><PageHero title="Offers" description="Membership plans shown on the website." /><OffersManager /></>;
}
