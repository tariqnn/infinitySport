import { PageHero } from '../../_components/PageHero';
import { PackagesManager } from './PackagesManager';

export const metadata = { title: 'Programs & prices' };

export default function Page() {
  return <><PageHero title="Programs & prices" description="Sports programs, schedules and prices." /><PackagesManager /></>;
}
