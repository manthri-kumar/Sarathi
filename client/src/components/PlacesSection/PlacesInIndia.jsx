import { useState } from "react";
import { useTranslation } from "react-i18next";
import PhotoCards from "./PhotoCards";
import catalog from "./destinationCatalog.json";

const destinations = catalog.filter(entry => !entry.descriptionKey && !["irani-chai", "biryani", "pesarattu"].includes(entry.id));

export default function PlacesInIndia() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  return <section className="places-india" aria-labelledby="places-india-title">
    <h2 id="places-india-title">{t("placesInIndia")}</h2>
    <p>{t("placesInIndiaIntro")}</p>
    <PhotoCards places={expanded ? destinations : destinations.slice(0, 4)} kind="places" saveable />
    <button type="button" className="places-india-toggle" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      {t(expanded ? "discoveryShowLess" : "viewAll")}
    </button>
  </section>;
}
