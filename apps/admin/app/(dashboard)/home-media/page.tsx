import { PageHero } from '../../_components/PageHero';
import { HomeMediaManager } from './HomeMediaManager';

export const metadata = { title: 'Home photos & videos' };

export default function Page() {
  return <><PageHero title="Home photos & videos" description="The row of photos and videos on the home page of the website." /><HomeMediaManager /></>;
}
