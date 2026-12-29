import { PageHero } from '../../_components/PageHero';
import { BookingsManager } from './BookingsManager';

export const metadata = { title: 'Court bookings' };

export default function Page() {
  return <><PageHero title="Court bookings" description="Confirm requests, move times and check who paid." /><BookingsManager /></>;
}
