import Link from 'next/link';
import { PageHero } from '../../_components/PageHero';

const operationalPortalUrl =
  process.env.NEXT_PUBLIC_OPERATIONAL_PORTAL_URL?.trim() ||
  (process.env.NODE_ENV === 'development' ? 'http://localhost:3002' : '');

export const metadata = {
  title: 'Portal'
};

export default function PortalLinkPage() {
  return (
    <>
      <PageHero
        eyebrow="Operations"
        title="Open Infinity Sport Portal"
        description="Jump into the operational portal for bookings, finance, and staff workflows."
        actions={
          operationalPortalUrl ? (
            <Link href={operationalPortalUrl} target="_blank" rel="noreferrer" className="glow-button inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold">
              Launch portal
            </Link>
          ) : (
            <span aria-disabled="true" className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-500">
              Portal URL not configured
            </span>
          )
        }
      />
      <div className="glass-card space-y-4 p-6">
        <h3 className="font-display text-2xl font-semibold text-slate-900">Why two platforms?</h3>
        <p className="text-sm text-slate-600">
          The admin website you are using now focuses on the marketing site content (hero, offers, landing modules). The
          operational portal handles member CRM, finance, and booking logistics.
        </p>
        {!operationalPortalUrl && (
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            The operational portal has no deployment URL configured for this environment. Set
            {' '}<code className="font-semibold">NEXT_PUBLIC_OPERATIONAL_PORTAL_URL</code>{' '}after the portal is deployed.
          </p>
        )}
        <p className="text-sm text-slate-600">
          The operational portal currently uses its own staff sign-in. Shared single sign-on and unified navigation are not connected yet.
        </p>
      </div>
    </>
  );
}

