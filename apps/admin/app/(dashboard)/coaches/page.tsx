import { PageHero } from '../../_components/PageHero';
import { CoachesManager } from './CoachesManager';

export const metadata = { title: 'Coaches' };

export default function Page() {
  return <><PageHero title="Coaches" description="The people families will meet at training." /><CoachesManager /></>;
}
