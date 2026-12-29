import { fetchFacilities, getLandingFallback } from '../../lib/apiClient';
import { FacilitiesSection } from '../_components/FacilitiesSection';

export const metadata = {
  title: 'Facilities'
};

export const dynamic = 'force-dynamic';

export default async function FacilitiesPage() {
  // Until photos are added in the admin, show the same venues as the home page.
  const saved = await fetchFacilities();
  const facilitiesData = (saved.length ? saved : getLandingFallback().facilityHighlights.map((item, index) => ({ ...item, imageUrl: undefined, id: `venue-${index}` }))).filter((facility) => {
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

  return <FacilitiesSection facilities={facilities} />;
}
