import { PageHero } from '../../_components/PageHero';
import { FacilitiesManager } from './FacilitiesManager';

export const metadata = { title: 'Facilities' };

export default function Page() {
  return <><PageHero title="Facilities" description="Courts and halls shown on the website." /><FacilitiesManager /></>;
}
