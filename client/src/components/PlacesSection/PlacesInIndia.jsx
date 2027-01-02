import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import PhotoCards from "./PhotoCards";
import catalog from "./destinationCatalog.json";

const destinations = catalog.filter(entry => !entry.descriptionKey && !["irani-chai", "biryani", "pesarattu"].includes(entry.id));

export default function PlacesInIndia() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const track = useRef(null);
  const scrollCards = direction => track.current?.scrollBy({ left: direction * Math.max(280, track.current.clientWidth * .72), behavior: "smooth" });
  return <section className="places-india" aria-labelledby="places-india-title">
    <div className="places-india-header">
      <div><h2 id="places-india-title">{t("placesInIndia")}</h2><p>{t("placesInIndiaIntro")}</p></div>
      <div className="places-india-controls">
        <button type="button" className="places-india-arrow" onClick={() => scrollCards(-1)} disabled={expanded} aria-label={t("previousPlaces")}>‹</button>
        <button type="button" className="places-india-arrow" onClick={() => scrollCards(1)} disabled={expanded} aria-label={t("nextPlaces")}>›</button>
        <button type="button" className="places-india-toggle" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
          {t(expanded ? "discoveryShowLess" : "viewAll")} {expanded ? "" : "→"}
        </button>
      </div>
    </div>
    <div className="places-india-track" ref={track} data-expanded={expanded}>
      <PhotoCards places={destinations} kind="places" saveable />
    </div>
  </section>;
}
