import { PageHero } from '../../_components/PageHero';
import { FooterForm } from './FooterForm';

export const metadata = { title: 'Contact details' };

export default function Page() {
  return <><PageHero title="Contact details" description="Shown at the bottom of every page on the website." /><FooterForm /></>;
}
