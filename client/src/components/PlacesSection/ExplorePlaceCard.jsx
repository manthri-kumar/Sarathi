import { useRef, useState } from "react";
import { Bookmark, ImageOff, Star, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { API_URL } from "../../config";
import "./ExplorePlaceCard.css";

const labels = { places: "Attraction", temples: "Temple · Heritage", beaches: "Coastal", parks: "Park · Wildlife", restaurants: "Restaurant", food: "Food", hotels: "Stay" };

export default function ExplorePlaceCard({ place, kind = "places" }) {
  const { t, i18n } = useTranslation();
  const [broken, setBroken] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const dialog = useRef(null);
  const number = value => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);
  const openDetails = async () => {
    setDetails(place);
    dialog.current?.showModal();
    if (!place.placeId) return;
    setDetailLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/places/details/${encodeURIComponent(place.placeId)}`);
      if (response.ok) {
        const data = await response.json();
        setDetails(current => current?.placeId === place.placeId ? { ...current, ...data } : current);
      }
    } catch { /* The verified card remains available when details are unavailable. */ }
    finally { setDetailLoading(false); }
  };
  const save = async () => {
    if (saving || saved) return;
    setSaving(true);
    try {
      const response = await fetch(`${API_URL}/api/saved`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ templateName: place.name, destination: place.name, image: place.image, places: [{ name: place.name, address: place.address, lat: place.lat, lng: place.lng }] }),
      });
      if (response.ok || response.status === 409) setSaved(true);
    } finally { setSaving(false); }
  };
  return <>
    <article className="explore-place-card">
      <div className="explore-place-image">
        {place.image && !broken ? <img src={place.image} alt={place.name} loading="lazy" onError={() => setBroken(true)} /> : <div className="explore-place-missing"><ImageOff size={20} aria-hidden="true" /><span>{t("photoUnavailable")}</span></div>}
        <span className="explore-place-category">{labels[kind] || t("explore")}</span>
        <button type="button" className="explore-place-save" onClick={save} disabled={saving || saved} aria-label={t(saved ? "savedPlace" : "savePlace")}><Bookmark size={17} fill={saved ? "currentColor" : "none"} aria-hidden="true" /></button>
      </div>
      <div className="explore-place-info">
        <h3 title={place.name}>{place.name}</h3>
        <p className="explore-place-location">{place.distanceKm != null ? t("discoveryDistance", { distance: number(place.distanceKm) }) : ""}{place.distanceKm != null && place.address ? " · " : ""}{place.address || t("discoveryAddressMissing")}</p>
        <div className="explore-place-footer">
          <div className="explore-place-rating">{Number.isFinite(place.rating) && <><Star size={14} fill="currentColor" aria-hidden="true" /><strong>{number(place.rating)}</strong>{Number.isFinite(place.reviewCount) && <small>({number(place.reviewCount)} {t("reviewCount")})</small>}</>}</div>
          <button type="button" className="explore-place-action" onClick={openDetails}>{t("explore")} <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </article>
    <dialog ref={dialog} className="explore-place-dialog" onClose={() => setDetails(null)}>
      <form method="dialog"><button type="submit" aria-label={t("ui_close")}><X size={18} /></button></form>
      {details && <><h2>{details.name}</h2><p>{details.address}</p>{detailLoading ? <span className="inline-spinner" role="status" /> : <>{details.description && <p>{details.description}</p>}{details.hours?.length > 0 && <ul>{details.hours.map(hour => <li key={hour}>{hour}</li>)}</ul>}<a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(details.name + ", " + (details.address || ""))}${details.placeId ? `&query_place_id=${encodeURIComponent(details.placeId)}` : ""}`} target="_blank" rel="noreferrer">{t("mapLink")} ↗</a></>}</>}
    </dialog>
  </>;
}
