import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { PageHero } from '../../_components/PageHero';
import { PORTAL } from '../../_components/nav';

export const metadata = { title: 'Staff portal' };

export default function Page() {
  return (
    <>
      <PageHero title="Staff portal" description="Members, invoices, receipts, finance and phone notifications are in the portal." actions={<a href={PORTAL} target="_blank" rel="noreferrer" className="btn-primary">Open the portal<ExternalLink className="h-4 w-4" /></a>} />
      <p className="text-sm text-[var(--text-muted)]">To give someone access, open <Link href="/users" className="font-semibold text-[var(--primary)] underline">Users &amp; access</Link>.</p>
    </>
  );
}
