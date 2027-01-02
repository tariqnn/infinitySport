import { notFound } from "next/navigation";
import { fetchEvents } from "../../../../lib/apiClient";
import { CampHero } from "../../../_components/site/CampHero";
import { Page } from "../../../_components/site/PageHero";
import { SummerCampRegistrationForm } from "../../../_components/SummerCampRegistrationForm";

export const metadata = {
  title: "Volleyball Summer Camp Registration",
};

export const dynamic = "force-dynamic";

const VOLLEYBALL_SUMMER_CAMP_PACKAGE_NAME = "Volleyball Summer Camp";

function isVolleyballSummerCamp(title: string) {
  const normalized = title.trim().toLowerCase();
  return normalized === "volleyball summer camp" || (normalized.includes("volleyball") && normalized.includes("summer camp"));
}

export default async function VolleyballSummerCampRegisterPage() {
  const events = await fetchEvents();
  const event = events.find((item) => isVolleyballSummerCamp(item.title));

  if (!event) {
    notFound();
  }

  const imageUrl = event.imageUrl || "/events.jpeg";
  const location = event.location || "Infinity Sports Academy";

  return (
    <Page>
      <CampHero
        title={event.title}
        lead={event.description || "Quick registration with simple choices for medical notes, uniform size, transport, media consent, and emergency contact."}
        location={location}
        imageUrl={imageUrl}
      />
      <section className="ip-paper">
        <div className="ip-form ip-form-wide">
          <SummerCampRegistrationForm packageName={VOLLEYBALL_SUMMER_CAMP_PACKAGE_NAME} campTitle={event.title} />
        </div>
      </section>
    </Page>
  );
}
