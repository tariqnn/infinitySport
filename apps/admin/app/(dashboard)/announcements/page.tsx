import { PageHero } from '../../_components/PageHero';
import { AnnouncementsManager } from './AnnouncementsManager';

export const metadata = { title: 'Announcements' };

export default function Page() {
  return <><PageHero title="Announcements" description="News for everyone who opens the website." /><AnnouncementsManager /></>;
}
