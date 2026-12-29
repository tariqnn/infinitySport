import { PageHero } from '../../_components/PageHero';
import { BookingAvailabilityManager } from './BookingAvailabilityManager';

export const metadata = { title: 'Blocked times' };

export default function Page() {
  return <><PageHero title="Blocked times" description="Hours used by clubs and teams, so the public cannot book them." /><BookingAvailabilityManager /></>;
}
