import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import PhotoCards from "../components/PlacesSection/PhotoCards";
import { regionalFood } from "../components/PlacesSection/regionalFood";
import { useExploreSearchContext } from "./ExploreSearchContext";
import { useLocationContext } from "../context/LocationContext";
import { API_URL } from "../config";
import "./Explore.css";

const categories = ["places", "restaurants", "food", "hotels"];
const emptyResult = { key: "", places: [], partial: false, error: "" };

export default function Explore() {
  const { t } = useTranslation();
  const { gps, manualCity, setManualCity, requestGps, status } = useLocationContext();
  const { selectedCity } = useExploreSearchContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("places");
  const [query, setQuery] = useState(manualCity);
  const [override, setOverride] = useState(null);
  const [result, setResult] = useState(emptyResult);
  const [retry, setRetry] = useState(0);
  const [editingLocation, setEditingLocation] = useState(false);

  const selection = override?.previousSelection === selectedCity ? override : selectedCity;
  const position = selection?.gps ? gps : selection || (!manualCity ? gps : null);
  const manual = selection?.manual || (!position && !selection?.gps ? manualCity : "");
  const city = position?.city || manual;
  const hasCoordinates = Number.isFinite(position?.lat) && Number.isFinite(position?.lng);
  const hasLocation = hasCoordinates || !!manual;
  const params = activeTab === "food" || !hasLocation ? "" : new URLSearchParams({
    category: activeTab,
    ...(hasCoordinates ? { lat: position.lat, lng: position.lng } : { city: manual }),
  }).toString();
  const searchKey = params ? params + ":" + retry : "";

  useEffect(() => {
    if (!searchKey) return;
    const controller = new AbortController();
    const apply = response => {
      if (!controller.signal.aborted) setResult({ ...emptyResult, key: searchKey, ...response });
    };
    fetch(API_URL + "/api/places?" + params, { signal: controller.signal })
      .then(async response => {
        if (response.status === 404) return apply({ error: "discoveryCityUnknown" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        apply({ places: Array.isArray(data.results) ? data.results : [], partial: data.partial });
      })
      .catch(() => apply({ error: "discoveryFailure" }));
    return () => controller.abort();
  }, [params, searchKey]);

  const searchCity = event => {
    event.preventDefault();
    if (!query.trim()) return;
    const manual = query.trim();
    setManualCity(manual);
    setOverride({ manual, previousSelection: selectedCity });
  };
  const useGps = () => {
    setManualCity("");
    setOverride({ gps: true, previousSelection: selectedCity });
    requestGps();
  };

  const isFood = activeTab === "food";
  const loading = !!searchKey && result.key !== searchKey;
  const places = isFood ? regionalFood(city || "") : loading ? [] : result.places;
  return <div className="dashboard">
    <Sidebar isOpen={sidebarOpen} />
    {sidebarOpen && <div className="overlay" onClick={() => setSidebarOpen(false)} />}
    <main className="main-content">
      <Navbar toggleSidebar={() => setSidebarOpen(value => !value)} showGreeting={false} />
      <section className="explore-results" aria-labelledby="explore-title">
        <div className="location-header">
          <div className="location-heading"><span aria-hidden="true">📍</span><h1 id="explore-title">{city || t("chooseCity")}</h1></div>
          <button type="button" className="change-location" onClick={() => setEditingLocation(value => !value)}>
            {t("changeLocation")}
          </button>
        </div>
        {editingLocation || !hasLocation ? <form className="dashboard-city" onSubmit={event => { searchCity(event); setEditingLocation(false); }}>
          <label htmlFor="explore-city">{t("cityForDiscovery")}</label>
          <input id="explore-city" value={query} onChange={event => setQuery(event.target.value)} maxLength={100} />
          <button type="submit" disabled={!query.trim()}>{t("discoveryFind")}</button>
          <button type="button" onClick={useGps}>{t("useGps")}</button>
        </form> : null}
        {status && (!manual || !hasLocation) && <p role="status" className="inline-notice">{t(status)}</p>}
        <nav className="tabs" aria-label={t("discoveryType")}>
          {categories.map(category => <button key={category} type="button"
            className={activeTab === category ? "active" : ""} aria-pressed={activeTab === category}
            onClick={() => setActiveTab(category)}>{t(category === "restaurants" ? "discoveryRestaurants" : category)}</button>)}
        </nav>
        {!hasLocation ? <p role="status" className="inline-notice">{t("chooseCity")}</p> :
          loading ? <p role="status" className="inline-notice">{t("loading")}</p> :
          !isFood && result.error ? <div role="alert" className="inline-notice">
            <p>{t(result.error)}</p>
            <button className="places-india-toggle" type="button" onClick={() => setRetry(value => value + 1)}>{t("ui_retry")}</button>
          </div> : <>
            {!isFood && places.length > 0 && <p className="explore-provider">Google Maps</p>}
            {places.length ? <PhotoCards key={activeTab + ":" + (searchKey || city)} places={places} kind={activeTab} /> :
              <p role="status" className="inline-notice">{t(isFood ? "discoveryFoodEmpty" : "discoveryEmpty")}</p>}
          </>}
      </section>
    </main>
  </div>;
}
