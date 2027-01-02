"use client";

import { useMemo, useState } from "react";
import { CampHero } from "../../../_components/site/CampHero";
import { Page } from "../../../_components/site/PageHero";
import {
  BASKETBALL_SUMMER_CAMP_PACKAGE_NAME,
  SummerCampRegistrationForm,
  SUMMER_CAMP_OPTIONS,
  WARRIORS_ASSISTANT_COACH_CAMP_PACKAGE_NAME,
  getSummerCampOption,
  type SummerCampOption,
} from "../../../_components/SummerCampRegistrationForm";

type Props = {
  eventTitle: string;
  eventDescription?: string;
  eventImageUrl: string;
  location: string;
  initialPackageName?: string;
  campOptions?: readonly SummerCampOption[];
};

const BASKETBALL_PAGE_CAMP_OPTIONS = SUMMER_CAMP_OPTIONS.filter((option) =>
  [BASKETBALL_SUMMER_CAMP_PACKAGE_NAME, WARRIORS_ASSISTANT_COACH_CAMP_PACKAGE_NAME].includes(option.packageName),
);

export function BasketballSummerCampRegisterClient({
  eventTitle,
  eventDescription,
  eventImageUrl,
  location,
  initialPackageName = BASKETBALL_SUMMER_CAMP_PACKAGE_NAME,
  campOptions = BASKETBALL_PAGE_CAMP_OPTIONS,
}: Props) {
  const [selectedPackageName, setSelectedPackageName] = useState(initialPackageName);
  const selectedCamp = getSummerCampOption(selectedPackageName);
  const isDefaultCamp = selectedCamp.packageName === BASKETBALL_SUMMER_CAMP_PACKAGE_NAME;
  const heroImageUrl = isDefaultCamp ? eventImageUrl : selectedCamp.heroImageUrl;
  const heroTitle = isDefaultCamp ? eventTitle : selectedCamp.label;
  const heroDescription = useMemo(() => {
    if (!isDefaultCamp) return selectedCamp.description;
    return (
      eventDescription ||
      "Quick registration with simple choices for medical notes, uniform size, transport, media consent, and emergency contact."
    );
  }, [eventDescription, isDefaultCamp, selectedCamp.description]);

  return (
    <Page>
      <CampHero title={heroTitle} lead={heroDescription} location={location} imageUrl={heroImageUrl} />
      <section className="ip-paper">
        <div className="ip-form ip-form-wide">
          <SummerCampRegistrationForm
            packageName={BASKETBALL_SUMMER_CAMP_PACKAGE_NAME}
            campTitle={heroTitle}
            campOptions={campOptions}
            selectedPackageName={selectedPackageName}
            onCampChange={(option) => setSelectedPackageName(option.packageName)}
          />
        </div>
      </section>
    </Page>
  );
}
