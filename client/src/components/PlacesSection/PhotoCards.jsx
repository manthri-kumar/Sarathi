import { useEffect, useId, useRef, useState } from "react";
import { Bookmark, ImageOff, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { API_URL } from "../../config";
import "./PhotoCards.css";

function PhotoCard({ place, kind, onExplore, saveable }) {
  const { t, i18n } = useTranslation();
  const [broken, setBroken] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const saving = useRef(false);
  const number = value => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);
  const categoryLabel = { places: "Attraction", temples: "Temple · Heritage", beaches: "Coastal", parks: "Park · Wildlife", restaurants: "Restaurant", food: "Food", hotels: "Stay" }[kind];
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      const response = await fetch(API_URL + "/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + localStorage.getItem("token") },
        body: JSON.stringify({
          templateName: place.name, destination: place.name, image: place.image,
          places: [{ name: place.name, address: place.address, lat: place.lat, lng: place.lng }],
        }),
      });
      const result = await response.json();
      setSaveStatus(response.ok || result.message === "Trip already saved" ? "savedPlace" : "discoverySaveFailed");
    } catch {
      setSaveStatus("discoverySaveFailed");
    } finally { saving.current = false; }
  };
  return <article className="travel-photo-card">
    {place.image && !broken ? <img src={place.image} alt="" loading="lazy" onError={() => setBroken(true)} /> :
      <span className="travel-photo-missing"><ImageOff size={18} aria-hidden="true" />{t("photoUnavailable")}</span>}
    {place.photoSource && <details className="travel-photo-credits">
      <summary>{t("discoveryPhotoCredit")}</summary>
      <div>
        <a href={place.photoSource} target="_blank" rel="noreferrer">{place.author} · {place.license}</a>
        {place.licenseUrl && <a href={place.licenseUrl} target="_blank" rel="noreferrer">{t("discoveryPhotoLicense")}</a>}
      </div>
    </details>}
    {categoryLabel && <span className="travel-photo-category">{categoryLabel}</span>}
    {saveable && <button type="button" className="travel-photo-save" onClick={save}
      aria-label={t(saveStatus === "savedPlace" ? "savedPlace" : "savePlace")} disabled={saveStatus === "savedPlace"}>
      <Bookmark size={18} fill={saveStatus === "savedPlace" ? "currentColor" : "none"} aria-hidden="true" />
    </button>}
    <div className="travel-photo-copy">
      <h3>{place.name}</h3>
      <p>{place.address || t("discoveryAddressMissing")}</p>
      {kind === "food" && place.descriptionKey && <p>{t(place.descriptionKey)}</p>}
      <div className="travel-photo-footer">
        <div className="travel-photo-meta">
          {kind !== "food" && Number.isFinite(place.rating) && <span className="travel-photo-rating">
            <Star size={15} fill="currentColor" aria-hidden="true"/><strong>{number(place.rating)}</strong>
            {Number.isFinite(place.reviewCount) && <small>({number(place.reviewCount)} {t("reviewCount")})</small>}
          </span>}
          {Number.isFinite(place.distanceKm) && <small>{t("discoveryDistance", { distance: number(place.distanceKm) })}</small>}
          {kind === "restaurants" && typeof place.openNow === "boolean" && <small>{t(place.openNow ? "ui_open_now" : "discoveryClosed")}</small>}
          {kind === "hotels" && <small>{t("discoveryNoHotelPrice")}</small>}
        </div>
        <button type="button" onClick={() => onExplore(place)}>{t("explore")} <span aria-hidden="true">→</span></button>
      </div>
      {saveStatus && <small role="status">{t(saveStatus)}</small>}
      {place.image && !broken && place.photoCredits?.map(credit => <a key={credit.url}
        className="travel-photo-credit" href={credit.url} target="_blank" rel="noreferrer">{credit.name}</a>)}
    </div>
  </article>;
}

export default function PhotoCards({ places, kind, saveable = false }) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState(null);
  const [providerDetail, setProviderDetail] = useState(null);
  const dialog = useRef(null);
  const titleId = useId();
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const source = detail?.source;
  const showDetails = async place => {
    request.current?.abort();
    setDetail(place);
    setProviderDetail(null);
    dialog.current.showModal();
    if (!place.placeId) return;
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(API_URL + "/api/places/details/" + encodeURIComponent(place.placeId), { signal: controller.signal });
      if (response.ok) {
        const data = await response.json();
        if (!controller.signal.aborted && data.placeId === place.placeId) setProviderDetail(data);
      }
    } catch { /* Keep the verified search result visible. */ }
  };
  const mapLink = detail && kind !== "food" && "https://www.google.com/maps/search/?" +
    new URLSearchParams({ api: "1", query: detail.name + ", " + (detail.address || ""),
      ...(detail.placeId ? { query_place_id: detail.placeId } : {}) });
  return <>
    <div className="travel-photo-grid">
      {places.map(place => <PhotoCard key={place.placeId || place.id} place={place} kind={kind} onExplore={showDetails} saveable={saveable} />)}
    </div>
    <dialog ref={dialog} className="travel-photo-dialog" aria-labelledby={titleId}
      onClose={() => { request.current?.abort(); setDetail(null); }}>
      <form method="dialog"><button type="submit">{t("ui_close")}</button></form>
      {detail && <>
        <h2 id={titleId}>{detail.name}</h2>
        <p>{providerDetail?.address || detail.address}</p>
        {detail.descriptionKey && <p>{t(detail.descriptionKey)}</p>}
        {providerDetail?.description && <p>{providerDetail.description}</p>}
        {providerDetail?.hours?.length > 0 && <ul>{providerDetail.hours.map(hour => <li key={hour}>{hour}</li>)}</ul>}
        {kind === "hotels" && <p>{t("discoveryNoHotelPrice")}</p>}
        {source && <a href={source} target="_blank" rel="noreferrer">{t("officialGuide")} ↗</a>}
        {mapLink && <a href={mapLink} target="_blank" rel="noreferrer">{t("mapLink")} ↗</a>}
      </>}
    </dialog>
  </>;
}
