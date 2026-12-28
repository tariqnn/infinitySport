import Link from 'next/link';
import { fetchFacilities } from '../../lib/apiClient';
import { FacilitiesSection } from '../_components/FacilitiesSection';

export const metadata = {
  title: 'Facilities'
};

export const dynamic = 'force-dynamic';

export default async function FacilitiesPage() {
  const facilitiesData = (await fetchFacilities()).filter((facility) => {
    const text = `${facility.id} ${facility.name} ${facility.description || ''}`.toLowerCase();
    return !text.includes('gymnast');
  });
  
  // Transform API data to match UI structure
  const facilities = facilitiesData.map((facility) => ({
    id: facility.id,
    name: facility.name,
    description: facility.description || '',
    imageUrl: facility.imageUrl || undefined,
    specs: [], // Not in current schema, can be added later
  }));

  return (
    <div className="bg-white py-24">
      <div className="mx-auto max-w-5xl px-6 text-center lg:px-0">
        <p className="text-sm uppercase tracking-[0.3em] text-brand-green-dark">Infinity Spaces</p>
        <h1 className="mt-4 text-5xl font-bold text-brand-black">Our Facility & Venues</h1>
        <p className="mt-4 text-lg text-gray-600">
          Infinity offers multiple premium spaces for training, events, and private sessions.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Link href="/contact" className="rounded-xl bg-[#003DA5] px-8 py-3 font-bold text-white shadow-button transition hover:shadow-button-hover hover:bg-[#003DA5]/90">
            Book a Campus Tour
          </Link>
          <Link href="/#facilities" className="rounded-full border-2 border-brand-lightBlue px-6 py-3 text-sm font-semibold text-brand-blue-primary transition hover:border-brand-green-primary hover:text-brand-green-primary">
            Back to highlights
          </Link>
        </div>
      </div>

      {/* Facilities Section with Expandable Cards */}
      <FacilitiesSection facilities={facilities} />
    </div>
  );
}

