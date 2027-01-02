import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import ExplorePlaceCard from "../components/PlacesSection/ExplorePlaceCard";
import { regionalFood } from "../components/PlacesSection/regionalFood";
import { useExploreSearchContext } from "./ExploreSearchContext";
import { useLocationContext } from "../context/LocationContext";
import { API_URL } from "../config";
import { CardSkeletons } from "../components/LoadingSkeleton/LoadingSkeleton";
import "./Explore.css";

const categories = [
  { id: "places", label: "Places", title: "Places & Attractions", search: null },
  { id: "temples", label: "Temples", title: "Temples & Heritage", search: "temple" },
  { id: "beaches", label: "Beaches", title: "Beaches & Coastal", search: "beach" },
  { id: "parks", label: "Parks", title: "Parks & Wildlife", search: "nature" },
  { id: "restaurants", label: "Restaurants", title: "Restaurants", search: null },
  { id: "food", label: "Food", title: "Food", search: null },
  { id: "hotels", label: "Hotels", title: "Hotels & Stays", search: null },
  { id: "hidden", label: "Hidden gems", title: "Hidden Gems", search: "hidden" },
];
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
  const [sort, setSort] = useState("recommended");
  const [visibleCount, setVisibleCount] = useState(12);

  const selection = override?.previousSelection === selectedCity ? override : selectedCity;
  const position = selection?.gps ? gps : selection || (!manualCity ? gps : null);
  const manual = selection?.manual || (!position && !selection?.gps ? manualCity : "");
  const city = position?.city || manual;
  const hasCoordinates = Number.isFinite(position?.lat) && Number.isFinite(position?.lng);
  const hasLocation = hasCoordinates || !!manual;
  const category = categories.find(item => item.id === activeTab) || categories[0];
  const params = activeTab === "food" || category.search === "hidden" || !hasLocation ? "" : category.search
    ? new URLSearchParams({ city: city || manual, category: category.search, limit: "20" }).toString()
    : new URLSearchParams({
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
        apply({ places: Array.isArray(data) ? data : (Array.isArray(data.results) ? data.results : []), partial: data.partial });
      })
      .catch(() => apply({ error: "discoveryFailure" }));
    return () => controller.abort();
  }, [params, searchKey]);

  useEffect(() => { setVisibleCount(12); setSort("recommended"); }, [activeTab, city]);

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
  const isUnsupported = category.search === "hidden";
  const loading = !!searchKey && result.key !== searchKey;
  const rawPlaces = isFood ? regionalFood(city || "") : loading ? [] : result.places;
  const places = [...rawPlaces].sort((a, b) => {
    if (sort === "nearest") return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
    if (sort === "highest") return (b.rating ?? -1) - (a.rating ?? -1);
    if (sort === "reviewed") return (b.reviewCount ?? -1) - (a.reviewCount ?? -1);
    return 0;
  });
  const shownPlaces = places.slice(0, visibleCount);
  return <div className="dashboard">
    <Sidebar isOpen={sidebarOpen} />
    {sidebarOpen && <div className="overlay" onClick={() => setSidebarOpen(false)} />}
    <main className="main-content">
      <Navbar toggleSidebar={() => setSidebarOpen(value => !value)} showGreeting={false} />
      <section className="explore-results" aria-labelledby="explore-title">
        <div className="location-header">
          <div className="location-heading"><span aria-hidden="true">📍</span><div><h1 id="explore-title">{city ? `${t("exploreHeading")} ${city}` : t("chooseCity")}</h1><p>{t("exploreDescription")}</p></div></div>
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
          {categories.map(item => <button key={item.id} type="button" title={item.title}
            className={activeTab === item.id ? "active" : ""} aria-pressed={activeTab === item.id}
            onClick={() => setActiveTab(item.id)}>{item.label}</button>)}
        </nav>
        {!hasLocation ? <p role="status" className="inline-notice">{t("chooseCity")}</p> :
          loading ? <CardSkeletons count={8} /> :
          !isFood && result.error ? <div role="alert" className="inline-notice">
            <p>{t(result.error)}</p>
            <button className="places-india-toggle" type="button" onClick={() => setRetry(value => value + 1)}>{t("ui_retry")}</button>
          </div> : isUnsupported ? <p role="status" className="inline-notice">{t("discoveryHiddenUnavailable")}</p> : <>
            {!isFood && places.length > 0 && <div className="explore-results-meta"><p className="explore-provider">Google Maps · {places.length} verified places</p><label>{t("sortPlaces")} <select value={sort} onChange={event => setSort(event.target.value)}><option value="recommended">{t("sortRecommended")}</option><option value="nearest">{t("sortNearest")}</option><option value="highest">{t("sortHighest")}</option><option value="reviewed">{t("sortReviewed")}</option></select></label></div>}
            {places.length ? <div className="explore-place-grid" key={activeTab + ":" + (searchKey || city)}>{shownPlaces.map(place => <ExplorePlaceCard key={place.placeId || place.id} place={place} kind={activeTab} />)}</div> :
              <p role="status" className="inline-notice">{t(isFood ? "discoveryFoodEmpty" : "discoveryEmpty")}</p>}
            {shownPlaces.length < places.length && <button className="explore-load-more" type="button" onClick={() => setVisibleCount(count => count + 12)}>{t("loadMorePlaces")}</button>}
          </>}
      </section>
    </main>
  </div>;
}
