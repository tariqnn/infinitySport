import { PageHero } from '../../_components/PageHero';
import { MessagesManager } from './MessagesManager';

export const metadata = { title: 'Messages' };

export default function Page() {
  return <><PageHero title="Messages" description="What visitors send from the contact form on the website." /><MessagesManager /></>;
}
