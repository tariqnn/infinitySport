import {
  RegistrationsPageClient,
  SUMMER_CAMP_PACKAGE_NAMES,
} from './RegistrationsPageClient';

export default async function RegistrationsPage({ searchParams }: { searchParams: Promise<{ search?: string | string[] }> }) {
  const { search } = await searchParams;
  const initialSearch = typeof search === 'string' ? search.slice(0, 100) : '';
  return (
    <RegistrationsPageClient
      key={initialSearch}
      initialSearch={initialSearch}
      excludedPackageNames={SUMMER_CAMP_PACKAGE_NAMES}
    />
  );
}
