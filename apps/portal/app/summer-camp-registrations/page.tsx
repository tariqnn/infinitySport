'use client';

import {
  RegistrationsPageClient,
  SUMMER_CAMP_PACKAGE_NAMES,
} from '../registrations/RegistrationsPageClient';

export default async function SummerCampRegistrationsPage({ searchParams }: { searchParams: Promise<{ search?: string | string[] }> }) {
  const { search } = await searchParams;
  const initialSearch = typeof search === 'string' ? search.slice(0, 100) : '';
  return (
    <RegistrationsPageClient
      key={initialSearch}
      initialSearch={initialSearch}
      includedPackageNames={SUMMER_CAMP_PACKAGE_NAMES}
      title="Summer Camp Registrations"
      subtitle="Registrations for Basketball, Volleyball, and Warriors Assistant Coach camps"
      listTitle="Summer camp registrations"
      allPackagesLabel="All summer camps"
      exportPrefix="summer-camp-registrations"
      hideAdminPackageTools
      allowIncludedPackageFilter
    />
  );
}
