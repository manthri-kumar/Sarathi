import { useTranslation as useUiTranslation } from "react-i18next";
import React, { useState, useRef, useCallback, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "../components/Navbar/Navbar";
import Sidebar from "../components/Sidebar/Sidebar";
import { createTripConfirmationNotification, createDraftSavedNotification } from "../services/notificationService";
import { API_URL } from "../config";
import { buildTripPayload } from "../services/tripPayload";
import "./Itinerary.css";
import QuoteBreakdown from "../components/ChatPanel/QuoteBreakdown";
import { initialPreferences, draftStorageKey, orderedStops, plannerInput, persistentItinerary, reviseDay } from "../services/itineraryDraft";
import destinationCatalog from "../components/PlacesSection/destinationCatalog.json";

const API_BASE = API_URL;
const GOOGLE_KEY = process.env.REACT_APP_GOOGLE_MAPS_KEY || "";

/* ── helpers ── */
const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";

/**
 * tripDuration — SINGLE source of truth for nights/days everywhere in this
 * file. "25 May - 28 May" → { days: 4, nights: 3 }. Previously this math
 * was duplicated in two places with different (and contradictory) formulas.
 */
const tripDuration = (startDate, endDate) => {
  if (!startDate || !endDate) return null;
  const days = Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1);
  return { days, nights: Math.max(0, days - 1) };
};

/**
 * normalizePlan — the restored plan must always be a plain, non-array
 * object so every `Object.values(plan)` / `plan[id]` call downstream is
 * safe. `JSON.parse` succeeds silently (no throw, so the surrounding
 * try/catch never fires) for any valid JSON value, including the literal
 * string "null", a JSON array, or a bare JSON string/number — none of
 * which is a usable plan. Returns the value itself when it's a genuine
 * plain object, otherwise null so the caller can fall back and self-heal
 * the stored key.
 */
const normalizePlan = (value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  return null;
};

const CATEGORIES = [
  { id: "beach",    label: "Beach",    icon: "🏖" },
  { id: "mountains",label: "Mountains",icon: "⛰" },
  { id: "heritage", label: "Heritage", icon: "🏛" },
  { id: "adventure",label: "Adventure",icon: "🧗" },
  { id: "family",   label: "Family",   icon: "👨‍👩‍👧" },
  { id: "nature",   label: "Nature",   icon: "🌿" },
  { id: "spiritual",label: "Spiritual",icon: "🛕" },
];

/* ════════════════════════════════════════════════════════════════
   PLACE DETAILS MODAL
════════════════════════════════════════════════════════════════ */
function PlaceDetailsModal({ place, onClose, onAdd, alreadyAdded }) {
  const { t: ui } = useUiTranslation();
  const [detail, setDetail]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote]       = useState("");
  const [photoIdx, setPhotoIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!place.placeId) { setDetail(place); setLoading(false); return () => { cancelled = true; }; }
    setLoading(true);
    fetch(`${API_BASE}/api/places/details/${place.placeId || place.id}`)
      .then((r) => r.json())
      .then((d) => { if (!cancelled) { setDetail(d); setLoading(false); } })
      .catch(() => {
        if (!cancelled) { setDetail(place); setLoading(false); }
      });
    return () => { cancelled = true; };
  }, [place]);

  const data     = detail || place;
  const photos   = data.photos?.length ? data.photos : [data.image].filter(Boolean);
  const mainPhoto = photos[photoIdx] || photos[0] || "";

  const handleAdd = () => {
    onAdd({ ...data, note });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="place-modal" onClick={(e) => e.stopPropagation()}>

        {/* header */}
        <div className="place-modal-header">
          <div>
            <h2>Add Place to Your Plan</h2>
            <p>Search and add places to include in your itinerary</p>
          </div>
        </div>

        {loading ? (
          <div className="modal-loading">
            <div className="skeleton-img" />
            <div className="skeleton-lines">
              <div className="skeleton-line w60" />
              <div className="skeleton-line w40" />
              <div className="skeleton-line w80" />
            </div>
          </div>
        ) : (
          <div className="place-modal-body">
            {/* left: hero + gallery */}
            <div className="modal-left">
              <div className="modal-hero-img">
                <img src={mainPhoto} alt={data.name} />
                <button className="modal-close-x" onClick={onClose}>✕</button>
              </div>

              {photos.length > 1 && (
                <div className="modal-gallery">
                  {photos.slice(0, 4).map((ph, i) => (
                    <div
                      key={i}
                      className={`gallery-thumb ${photoIdx === i ? "active" : ""}`}
                      onClick={() => setPhotoIdx(i)}
                    >
                      <img src={ph} alt="" />
                      {i === 3 && photos.length > 4 && (
                        <div className="gallery-more">+{photos.length - 4}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* categories */}
              <div className="modal-section">
                <h4>Categories</h4>
                <p className="modal-section-sub">Select categories that best describe this place</p>
                <div className="modal-tags-row">
                  {(data.tags || ["Tourist Spot"]).map((tag, i) => (
                    <span key={i} className="modal-tag active">{tag}</span>
                  ))}
                  {CATEGORIES.filter((c) => !(data.tags || []).includes(c.label)).slice(0, 4).map((c) => (
                    <span key={c.id} className="modal-tag">{c.icon} {c.label}</span>
                  ))}
                </div>
              </div>

              {/* notes */}
              <div className="modal-section">
                <h4>Add Notes (Optional)</h4>
                <textarea
                  className="modal-notes"
                  placeholder="Add your personal notes about this place..."
                  value={note}
                  maxLength={300}
                  onChange={(e) => setNote(e.target.value)}
                />
                <span className="modal-char-count">{note.length}/300</span>
              </div>
            </div>

            {/* right: info */}
            <div className="modal-right">
              <h3 className="modal-place-name">{data.name}</h3>
              <p className="modal-place-addr">📍 {data.address}</p>

              <div className="modal-rating-row">
                {data.rating && (
                  <span className="modal-rating">⭐ {data.rating}
                    {data.reviewCount && <span className="modal-reviews"> ({(data.reviewCount/1000).toFixed(1)}K reviews)</span>}
                  </span>
                )}
                {(data.tags || []).slice(0, 1).map((t, i) => (
                  <span key={i} className="modal-tag active sm">{t}</span>
                ))}
              </div>

              {data.description && (
                <p className="modal-description">{data.description}</p>
              )}

              {/* travel info pills */}
              <div className="modal-info-pills">
                <div className="info-pill">
                  <span className="pill-label">Best Time to Visit</span>
                  <span className="pill-value">{data.bestTime || "Check locally"}</span>
                </div>
                <div className="info-pill">
                  <span className="pill-label">Time Required</span>
                  <span className="pill-value">{data.timeRequired || "Check with venue"}</span>
                </div>
                <div className="info-pill">
                  <span className="pill-label">Entry Fee</span>
                  <span className="pill-value">{data.entryFee || "Check with venue"}</span>
                </div>
              </div>

              {data.hours?.length > 0 && (
                <div className="modal-hours">
                  <h4>Opening Hours</h4>
                  {data.hours.slice(0, 3).map((h, i) => (
                    <p key={i} className="hour-line">{h}</p>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* footer */}
        <div className="place-modal-footer">
          <button className="modal-cancel-btn" onClick={onClose}>{ui("ui_cancel")}</button>
          <button
            className="modal-add-btn"
            onClick={handleAdd}
            disabled={alreadyAdded}
          >
            {alreadyAdded ? "✓ Added" : "Add to Plan"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ItineraryPlaceCard({ place, added, onAdd, onDetails }) {
  const { t: ui } = useUiTranslation();
  const [broken, setBroken] = useState(false);
  const tags = place.tags || (place.name.toLowerCase().includes("beach") ? ["Coastal"] : place.name.toLowerCase().includes("hampi") ? ["Heritage"] : ["Destination"]);
  return <article className="itinerary-place-card">
    <div className="itinerary-place-image">
      {place.image && !broken ? <img src={place.image} alt={place.name} loading="lazy" onError={() => setBroken(true)} /> : <div className="itinerary-place-missing">{ui("photoUnavailable")}</div>}
      <span>{tags[0]}</span>
    </div>
    <div className="itinerary-place-info">
      <h3 title={place.name}>{place.name}</h3>
      <p>{place.address}</p>
      {Number.isFinite(place.rating) && <small className="itinerary-place-rating">★ {place.rating}{Number.isFinite(place.reviewCount) ? ` (${place.reviewCount} ${ui("reviewCount")})` : ""}</small>}
      <button type="button" onClick={() => onAdd(place)} disabled={added}>{added ? `✓ ${ui("itineraryAdded")}` : `+ ${ui("itineraryAdd")}`}</button>
      <button type="button" className="itinerary-place-details" onClick={() => onDetails(place)}>{ui("explore")} →</button>
    </div>
  </article>;
}

/* ════════════════════════════════════════════════════════════════
   MINI MAP
════════════════════════════════════════════════════════════════ */
function MiniMap({ places, city }) {
  if (!places.length && !city) return null;

  const base = "https://maps.googleapis.com/maps/api/staticmap";
  const size = "360x220";
  const styleParams = [
    "feature:all|element:geometry|color:0x1a1a2e",
    "feature:water|element:geometry|color:0x0d1b2a",
    "feature:road|element:geometry|color:0x2a2a4a",
    "feature:poi|element:labels|visibility:off",
  ]
    .map((s) => `style=${encodeURIComponent(s)}`)
    .join("&");

  if (GOOGLE_KEY && places.length > 0) {
    const markers = places.map((p) => `markers=color:green%7C${p.lat},${p.lng}`).join("&");
    const center = `${places[0].lat},${places[0].lng}`;
    const mapSrc = `${base}?center=${encodeURIComponent(center)}&zoom=11&size=${size}&${styleParams}&${markers}&key=${GOOGLE_KEY}`;

    return (
      <div className="mini-map-container">
        <img src={mapSrc} alt="Map" className="mini-map-img" />
        <div className="map-overlay-label">📍 {city || "Trip Map"}</div>
      </div>
    );
  }

  const q = city || (places[0] ? `${places[0].lat},${places[0].lng}` : "India");
  return (
    <div className="mini-map-container">
      <iframe
        title="map"
        src={`https://maps.google.com/maps?q=${encodeURIComponent(q)}&output=embed&z=12`}
        className="mini-map-iframe"
        loading="lazy"
      />
      <div className="map-overlay-label">📍 {q}</div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════
   MAIN ITINERARY PAGE
════════════════════════════════════════════════════════════════ */
export default function Itinerary() {
  const { t: ui } = useUiTranslation();
  const navigate     = useNavigate();

  const [city,        setCity]        = useState("");
  const [startDate,   setStartDate]   = useState("");
  const [endDate,     setEndDate]     = useState("");
  const [travellers,  setTravellers]  = useState(2);
  const [transportMode, setTransportMode] = useState("car");
  const [pace, setPace] = useState("standard");
  const [budget, setBudget] = useState("");
  const [travellerOpen, setTravellerOpen] = useState(false);
  const [activeFilter, setActiveFilter]  = useState("");

  const [places,      setPlaces]      = useState(() => destinationCatalog.slice(0, 4).map(place => ({ ...place, address: place.address, tags: [place.name === "Hampi" ? "Heritage" : place.name.includes("Kerala") ? "Backwaters" : "Destination"] })));
  const [hasSearched, setHasSearched] = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState("");

  const [plan,        setPlan]        = useState({}); // { placeId: placeObj }
  const [itinerary,   setItinerary]   = useState(null);
  const [itinLoading, setItinLoading] = useState(false);

  const [selectedPlace, setSelectedPlace] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const touchStartX = useRef(0);

  const [query] = useSearchParams();
  const source = query.get("draft") ? "saved" : "trips";
  const recordId = query.get("draft") || query.get("trip");
  const [record,setRecord] = useState(null);
  const [settings,setSettings] = useState(initialPreferences);
  const [replacement,setReplacement] = useState(null);
  const [saving,setSaving] = useState(false);
  const [ready,setReady] = useState(false);
  const pending = useRef();
  const restored = useRef(false);
  const updateSetting = e => setSettings(prev=>({...prev,[e.target.name]:e.target.type==="checkbox"?e.target.checked:e.target.value}));
  useEffect(()=>{
    const controller = new AbortController();
    setReady(false); setRecord(null);
    if (!recordId) {
      try {
        const key = draftStorageKey();
        const saved = key && localStorage.getItem(key);
        if (saved) setPlan(normalizePlan(JSON.parse(saved)) || {});
      } catch { setError("Your local draft could not be loaded."); }
      setReady(true);
    } else {
      setPlan({}); setItinerary(null);
      fetch(API_BASE+"/api/"+source+"/"+encodeURIComponent(recordId),{
        headers:{Authorization:"Bearer "+localStorage.getItem("token")},signal:controller.signal,
      }).then(async response=>{
        if (!response.ok) throw new Error("This plan is unavailable for your account.");
        const item = await response.json();
        const next = orderedStops(item.places || []);
        if (controller.signal.aborted) return;
        const saved = item.itinerary;
        setPlan(next); setCity(item.destination || ""); setTravellers(item.travellers || 1);
        setBudget(item.budget ?? ""); setStartDate(item.startDate || ""); setEndDate(item.endDate || "");
        setSettings({...initialPreferences,...saved?.settings}); setTransportMode(saved?.transportMode || "car");
        setPace(saved?.pace || "standard"); setRecord(item);
        restored.current = true;
        setItinerary(Array.isArray(saved?.schedule) && saved.schedule.every(day=>Array.isArray(day?.slots)) ? saved : null);
        setReady(true);
      }).catch(error=>{if(!controller.signal.aborted) setError(error.message);});
    }
    return ()=>controller.abort();
  },[recordId,source]);
  useEffect(()=>{
    const key=draftStorageKey();
    if (key && ready && !recordId) {
      try { localStorage.setItem(key, JSON.stringify(plan)); } catch { setError("Save a draft to keep these stops."); }
    }
  },[plan,recordId,ready]);

  /* touch swipe for sidebar */
  const handleTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchEnd   = (e) => {
    const diff = e.changedTouches[0].clientX - touchStartX.current;
    if (diff >  80) setSidebarOpen(true);
    if (diff < -80) setSidebarOpen(false);
  };

  /* ── search ── */
  const handleSearch = useCallback(async () => {
    if (!city.trim()) return;
    setLoading(true);
    setError("");
    setHasSearched(true);
    setPlaces([]);
    setItinerary(null);

    try {
      const params = new URLSearchParams({ city: city.trim(), limit: "12" });
      if (activeFilter) params.set("category", activeFilter);

      const res  = await fetch(`${API_BASE}/api/places/search?${params}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to fetch places");
      if (!Array.isArray(data) || !data.length) {
        setError(`No places found for "${city}". Try a different destination.`);
        return;
      }
      setPlaces(data);
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [city, activeFilter]);

  /* search on Enter */
  const handleKeyDown = (e) => { if (e.key === "Enter") handleSearch(); };

  /* ── plan management ── */
  const addToPlan = useCallback((place) => {
    if (replacement) {
      setPlan(prev => orderedStops(Object.values(prev).map(p=>(p.id||p.placeId)===replacement ? place : p)));
      setReplacement(null);
    } else setPlan((prev) => ({ ...prev, [place.id || place.placeId]: place }));
    setItinerary(null);
  }, [replacement]);

  const removeFromPlan = useCallback((id) => {
    setPlan((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setItinerary(null);
  }, []);

  useEffect(() => {
    if (restored.current) restored.current=false;
    else setItinerary(null);
    setItinLoading(false);
    return ()=>pending.current?.abort();
  }, [startDate, endDate, travellers, transportMode, pace, budget, settings, city, plan]);

  const clearPlan = () => {
    setPlan({});
    setItinerary(null);
    setReplacement(null);
  };

  const planArray   = Object.values(plan || {});
  const planCount   = planArray.length;

  /* ── AI itinerary ── */
  const generateItinerary = async (dayNumber) => {
    if (!planCount) return;
    pending.current?.abort();
    const controller = pending.current = new AbortController();
    setItinLoading(true); setError("");
    try {
      const res  = await fetch(`${API_BASE}/api/itinerary/optimize`, {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
        signal:controller.signal,
        body: JSON.stringify(plannerInput({places:dayNumber ? reviseDay(itinerary,planArray,dayNumber) : planArray,
          city,startDate,endDate,travellers,transportMode,pace,budget,settings:dayNumber ? {...settings,fixedOrder:true} : settings})),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (!controller.signal.aborted) {
        if (dayNumber) data.schedule = data.schedule.map(day=>day.day===dayNumber?day:itinerary.schedule.find(d=>d.day===day.day) || day);
        setItinerary(data);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError("Could not generate itinerary. " + err.message);
    } finally {
      if (!controller.signal.aborted) setItinLoading(false);
    }
  };

  /* ── confirm & save ── */
  const handleConfirmTrip = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const token = localStorage.getItem("token");
      const payload = buildTripPayload({
        itinerary:persistentItinerary(itinerary,settings,transportMode,pace),
        places: planArray,
        destination: city,
        travellers,
        startDate,
        endDate,
        budget,
      });
      const editing = record && source==="trips";
      if (editing) payload.name=record.name;
      const response = await fetch(API_BASE+"/api/trips"+(editing ? "/"+record._id:""), {
        method:editing ? "PUT":"POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("Trip could not be saved");
      createTripConfirmationNotification(planCount);
      clearPlan();
      navigate("/my-trips");
    } catch {
      setError("Failed to save trip. Please try again.");
    } finally {setSaving(false);}
  };

  const handleSaveDraft = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const token = localStorage.getItem("token");
      const editing = record && source==="saved";
      const response = await fetch(API_BASE+"/api/saved"+(editing ? "/"+record._id:""), {
        method:editing ? "PUT":"POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ templateName: editing ? record.templateName : (city || "Trip")+" draft", destination:city, budget, places:planArray, travellers, startDate, endDate, itinerary:persistentItinerary(itinerary,settings,transportMode,pace) }),
      });
      if (!response.ok) throw new Error("Draft could not be saved");
      createDraftSavedNotification();
      navigate("/saved");
    } catch (error) {
      setError("Draft could not be saved. Check the details or open your saved draft.");
    } finally {setSaving(false);}
  };

  /* ── date display + duration (single source of truth) ── */
  const dateLabel = startDate && endDate
    ? `${formatDate(startDate)} - ${formatDate(endDate)}`
    : "Select Dates";

  const duration = tripDuration(startDate, endDate); // { days, nights } | null

  /* ════════════════════════════════════════════════════════════════ */
  return (
    <div
      className="itin-layout"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <Sidebar isOpen={sidebarOpen} />
      {sidebarOpen && (
        <div className="backdrop-overlay" onClick={() => setSidebarOpen(false)} />
      )}

      <div className="itin-main">
        <Navbar toggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        {/* ── HERO HEADER ── */}
        <div className="itin-hero">
          <h1 className="itin-title">✦ Plan Your Trip</h1>
          <p className="itin-subtitle">Discover amazing destinations and build your perfect itinerary</p>
        </div>

        {/* ══════════════════════════════════════════════════════
            SEARCH BAR — premium Google Travel style
        ══════════════════════════════════════════════════════ */}
        <div className="search-bar-card planning-form-card">
          {/* destination input */}
          <div className="search-segment origin-seg">
            <span className="seg-icon">⌖</span>
            <label htmlFor="itinerary-origin">{ui("itineraryStartingLocation")}</label>
            <input id="itinerary-origin" className="seg-input" type="text" placeholder={ui("itineraryWhereFrom")} value={settings.origin} name="origin" onChange={updateSetting} />
          </div>

          <div className="search-segment destination-seg">
            <span className="seg-icon">📍</span>
            <label htmlFor="itinerary-destination">{ui("itineraryDestination")}</label>
            <input
              id="itinerary-destination"
              className="seg-input"
              type="text"
              placeholder="Where to?"
              aria-label={ui("ui_destination_city")}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>

          <div className="search-divider" />

          <div className="search-segment transport-seg">
            <label htmlFor="itinerary-transport">{ui("ui_local_transport")}</label>
            <select id="itinerary-transport" value={transportMode} onChange={(e) => setTransportMode(e.target.value)}>
              <option value="car">Car</option><option value="bike">Bike</option><option value="walking">Walking</option>
              <option value="bus">Bus</option><option value="train">Train</option>
            </select>
          </div>

          <div className="search-segment pace-seg">
            <label htmlFor="itinerary-pace">{ui("ui_pace")}</label>
            <select id="itinerary-pace" value={pace} onChange={(e) => setPace(e.target.value)}>
              <option value="standard">Standard</option><option value="relaxed">Relaxed</option>
            </select>
          </div>

          <div className="search-segment budget-seg">
            <label htmlFor="itinerary-budget">{ui("ui_budget")}</label>
            <input id="itinerary-budget" type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>

          <div className="search-divider" />

          {/* date picker */}
          <div className="search-segment date-seg">
            <span className="seg-icon">📅</span>
            <div className="date-inputs">
              <input
                type="date"
                className="date-input"
                aria-label={ui("ui_trip_start_date")}
                value={startDate}
                min={new Date().toISOString().split("T")[0]}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate && e.target.value > endDate) setEndDate("");
                }}
              />
              <span className="date-sep">→</span>
              <input
                type="date"
                className="date-input"
                aria-label={ui("ui_trip_end_date")}
                value={endDate}
                min={startDate || new Date().toISOString().split("T")[0]}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            {(startDate || endDate) && (
              <span className="date-label-display">{dateLabel}</span>
            )}
          </div>

          <div className="search-divider" />

          {/* travellers */}
          <div className="search-segment traveller-seg" role="button" tabIndex={0} aria-label={ui("ui_travellers")} aria-expanded={travellerOpen} onClick={() => setTravellerOpen((o) => !o)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setTravellerOpen((open) => !open); } }}>
            <span className="seg-icon">👤</span>
            <span className="traveller-label">{travellers} Traveller{travellers !== 1 ? "s" : ""}</span>
            <span className="chevron">▾</span>

            {travellerOpen && (
              <div className="traveller-dropdown" onClick={(e) => e.stopPropagation()}>
                <div className="traveller-row">
                  <div>
                    <div className="tv-title">Adults</div>
                    <div className="tv-sub">Ages 13+</div>
                  </div>
                  <div className="counter-group">
                    <button onClick={() => setTravellers((t) => Math.max(1, t - 1))}>−</button>
                    <span>{travellers}</span>
                    <button onClick={() => setTravellers((t) => Math.min(20, t + 1))}>+</button>
                  </div>
                </div>
                <button
                  className="traveller-done"
                  onClick={() => setTravellerOpen(false)}
                >
                  Done
                </button>
              </div>
            )}
          </div>

          {/* search button */}
          <button className="search-main-btn discovery-btn" onClick={handleSearch} disabled={loading}>
            {loading ? <span className="btn-spinner" /> : ui("itineraryFindSuggestions")}
          </button>
          <button className="search-main-btn generate-form-btn" onClick={() => generateItinerary()} disabled={!ready || !planCount || itinLoading}>
            {itinLoading ? <span className="btn-spinner" /> : `✦ ${ui("itineraryGenerate")}`}
          </button>
        </div>

        {/* category filter chips */}
        <div className="filter-chips-row">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              className={`filter-chip ${activeFilter === c.id ? "active" : ""}`}
              onClick={() => {
                const next = activeFilter === c.id ? "" : c.id;
                setActiveFilter(next);
              }}
            >
              {c.icon} {c.label}
            </button>
          ))}
          {activeFilter && (
            <button className="filter-chip clear-filter" onClick={() => setActiveFilter("")}>
              ✕ Clear
            </button>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════
            MAIN GRID — places left, plan panel right
        ══════════════════════════════════════════════════════ */}
        <div className="itin-grid">

          {/* ── SUGGESTED PLACES ── */}
          <div className="places-panel">
            <div className="panel-heading">
              <span className="panel-icon">📖</span>
              <div>
                <h2>{ui("ui_suggested_places")}</h2>
                <p>{hasSearched ? ui("itinerarySearchResults") : ui("itineraryCatalogIdeas")}</p>
              </div>
            </div>

            {/* error */}
            {error && (
              <div className="search-error">
                <span>⚠️</span> {error}
              </div>
            )}

            {/* empty state */}
            {!loading && !error && !places.length && (
              <div className="empty-places">
                <div className="empty-places-icon">🗺️</div>
                <p>No locations showing yet</p>
                <span>Type a destination in the search box above to discover matching suggestions.</span>
              </div>
            )}

            {/* skeleton loaders */}
            {loading && (
              <div className="places-list">
                {[1,2,3,4].map((i) => (
                  <div key={i} className="place-card skeleton">
                    <div className="place-num skeleton-num" />
                    <div className="place-img-wrap skeleton-img" />
                    <div className="place-info">
                      <div className="skeleton-line w60" />
                      <div className="skeleton-line w40" />
                      <div className="skeleton-line w80" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* place list */}
            {!loading && places.length > 0 && (
              <div className="itinerary-place-grid">
                {places.map((place, idx) => {
                  const isAdded = !!plan[place.id];
                  return <ItineraryPlaceCard key={place.id} place={place} added={isAdded} onAdd={addToPlan} onDetails={setSelectedPlace} />;
                })}
              </div>
            )}
          </div>

          {/* ── RIGHT PANEL: Your Plan + Map ── */}
          <div className="plan-column">

            {/* plan panel */}
            <div className="plan-panel">
              <div className="plan-panel-header">
                <div className="plan-header-left">
                  <span className="plan-icon">📋</span>
                  <div>
                    <h3>{ui("ui_your_plan")}</h3>
                    {planCount > 0 && (
                      <p className="plan-meta">
                        {duration ? `${duration.nights} Nights, ${duration.days} Days · ` : ""}
                        {planCount} Place{planCount !== 1 ? "s" : ""}
                      </p>
                    )}
                  </div>
                </div>
                {planCount > 0 && (
                  <button className="clear-plan-btn" onClick={clearPlan}>
                    🗑 Clear All
                  </button>
                )}
              </div>

              <details className="journey-settings">
                <summary>Journey, stay and accessibility</summary>
                <label>{ui("ui_starting_city")}<input name="origin" value={settings.origin} onChange={updateSetting}/></label>
                <label><input type="checkbox" name="roundTrip" checked={settings.roundTrip} onChange={updateSetting}/> Return journey</label>
                {settings.origin && <>
                  <label>Outbound allowance in minutes<input type="number" min="1" name="outboundMinutes" value={settings.outboundMinutes} onChange={updateSetting}/></label>
                  {settings.roundTrip && <label>Return allowance in minutes<input type="number" min="1" name="returnMinutes" value={settings.returnMinutes} onChange={updateSetting}/></label>}
                </>}
                <label>{ui("ui_accommodation")}<select name="hotelType" value={settings.hotelType} onChange={updateSetting}>
                  <option value="none">No hotel</option><option value="budget">Budget</option><option value="standard">Standard</option><option value="luxury">Luxury</option>
                </select></label>
                {settings.hotelType!=="none" && <>
                  <label>{ui("ui_rooms")}<input type="number" min="1" max={travellers} name="rooms" value={settings.rooms} onChange={updateSetting}/></label>
                  <label>{ui("ui_check_in")}<input type="time" name="checkIn" value={settings.checkIn} onChange={updateSetting}/></label>
                  <label>{ui("ui_check_out")}<input type="time" name="checkOut" value={settings.checkOut} onChange={updateSetting}/></label>
                </>}
                <label><input type="checkbox" name="wheelchair" checked={settings.wheelchair} onChange={updateSetting}/> Require confirmed wheelchair access</label>
                <label><input type="checkbox" name="fixedOrder" checked={settings.fixedOrder} onChange={updateSetting}/> Prefer my stop order</label>
              </details>
              {replacement && <p role="status">Choose a new attraction from search results. <button onClick={()=>setReplacement(null)}>Cancel replacement</button></p>}
              {/* trip meta chips */}
              {(duration || travellers > 1) && (
                <div className="plan-meta-chips">
                  {duration && (
                    <div className="meta-chip">
                      <span>⏱</span>
                      <div>
                        <div className="chip-label">Trip Duration</div>
                        <div className="chip-val">{duration.nights} Nights, {duration.days}{ui("ui_days")}</div>
                      </div>
                    </div>
                  )}
                  <div className="meta-chip">
                    <span>👥</span>
                    <div>
                      <div className="chip-label">Travelers</div>
                      <div className="chip-val">{travellers} Adult{travellers !== 1 ? "s" : ""}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* empty state */}
              {!planCount && (
                <div className="plan-empty">
                  <div className="plan-empty-icon">🗺️</div>
                  <p>Your itinerary is empty</p>
                  <span>Add places from suggestions to build your perfect trip</span>
                </div>
              )}

              {/* plan items */}
              {planCount > 0 && !itinerary && (
                <div className="plan-items">
                  {planArray.map((p, i) => (
                    <div key={p.id || p.placeId} className="plan-item">
                      <span className="plan-item-num">{i + 1}</span>
                      <img
                        src={p.image}
                        alt={p.name}
                        className="plan-item-img"
                        onError={(e) => { e.target.style.display = "none"; }}
                      />
                      <div className="plan-item-info">
                        <div className="plan-item-name">{p.name}</div>
                        <div className="plan-item-addr">{p.address?.split(",")[1]?.trim() || ""}</div>
                        {p.note && <div className="plan-item-note">📝 {p.note}</div>}
                      </div>
                      <div className="stop-controls">
                        {[-1,1].map(delta=><button key={delta} aria-label={"Move "+p.name+(delta<0?" up":" down")} disabled={!planArray[i+delta]} onClick={()=>{
                          const next=[...planArray]; [next[i],next[i+delta]]=[next[i+delta],next[i]];
                          setPlan(orderedStops(next));setSettings({...settings,fixedOrder:true});
                        }}>{delta<0?"↑":"↓"}</button>)}
                        <button onClick={()=>setReplacement(p.id || p.placeId)}>Replace</button>
                      </div>
                      <button
                        className="plan-item-remove"
                        onClick={() => removeFromPlan(p.id || p.placeId)}
                        title="Remove"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Suggested order view */}
              {itinerary && (
                <div className="itinerary-view">
                  <p role="status">{itinerary.feasibilityNote || "Visit times and opening hours have not been verified."}</p>
                  <button className="save-template-btn" onClick={()=>setItinerary(null)}>Edit stops</button>
                  {itinerary.journeys?.map(j=><p key={j.key}>{j.from} → {j.to} · {j.minutes ? j.minutes+" min · "+(j.source==="traveller"?"your allowance":"route provider") : "Duration unavailable"}</p>)}
                  <QuoteBreakdown pricing={itinerary.pricing}/>
                  {itinerary.schedule.map((day) => (
                    <div key={day.day} className="itin-day">
                      <div className="itin-day-label">
                        Day {day.day}{day.date ? ` · ${day.date}` : ""}
                      </div>
                      {day.slots.length>1 && <button className="save-template-btn" disabled={itinLoading} onClick={()=>generateItinerary(day.day)}>Replan day {day.day}</button>}
                      {day.slots.map((slot, si) => (
                        <div key={si} className="itin-slot">
                          <span className="slot-time">{slot.time}</span>
                          <div className="slot-info">
                            <div className="slot-name">{slot.place.name}</div>
                            <div className="slot-duration">{slot.start}–{slot.end} · {slot.duration} · Travel {slot.travelMinutes} min ({slot.travelSource === "google_distance_matrix" ? "provider" : "estimate"})</div>
                            <div className="slot-duration">{slot.timingNote}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                  {itinerary.unscheduled?.length > 0 && <div role="alert">
                    <h3>Could not fit these stops</h3>
                    <ul>{itinerary.unscheduled.map((item, index) => <li key={item.place.placeId || index}>{item.place.name}: {item.reason}</li>)}</ul>
                  </div>}
                </div>
              )}

              {/* action buttons */}
              <div className="plan-actions">
                <button
                  className="ai-itin-btn"
                  onClick={()=>generateItinerary()}
                  disabled={!ready || !planCount || itinLoading}
                >
                  {itinLoading ? <span className="btn-spinner" /> : "✨"} Suggest Visit Order
                </button>

                <button className="save-template-btn" onClick={handleSaveDraft} disabled={!ready || !planCount || saving || itinLoading}>
                  {record && source==="saved"?"Update draft":"Save draft"}
                </button>

                {itinerary && (
                  <button className="confirm-trip-btn" onClick={handleConfirmTrip} disabled={saving || itinLoading || !ready}>
                    {record && source==="trips"?"Update trip":"Save Trip Plan"}
                  </button>
                )}
              </div>
            </div>

            {/* mini map */}
            <MiniMap places={planArray.filter((p) => p.lat && p.lng)} city={city} />

            {/* help card */}
            {!planCount && (
              <div className="help-card">
                <h4>Need Help Planning?</h4>
                <p>Let our AI travel assistant help you</p>
                <button className="chat-ai-btn" onClick={() => navigate("/temples")}>
                  💬 Chat with AI
                </button>
              </div>
            )}
          </div>
        </div>

        {/* tip bar */}
        <div className="tip-bar">
          💡 Tip: Add more places and click on AI Generate Itinerary to get your personalized travel plan.
        </div>
      </div>

      {/* Place Details Modal */}
      {selectedPlace && (
        <PlaceDetailsModal
          place={selectedPlace}
          onClose={() => setSelectedPlace(null)}
          onAdd={addToPlan}
          alreadyAdded={!!plan[selectedPlace.id || selectedPlace.placeId]}
        />
      )}
    </div>
  );
}
