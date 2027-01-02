import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import "./RecommendedPlaces.css";
import { API_URL } from "../../config";

const API_BASE = API_URL;

const CARDS_PER_SLIDE_DESKTOP = 5;
const CARDS_MOBILE = 4;
const emptyPlaces = [];
const recommendationInFlight = new Map();
const cooldownKey = "sarathi:recommendationCooldown";
let accountCooldown = null;
const districtGuide = [
  { id: "guide-kailasagiri", name: "Kailasagiri", source: "https://visakhapatnam.ap.gov.in/tourist-place/kailasagiri/" },
  { id: "guide-submarine", name: "INS Kursura Submarine Museum", source: "https://visakhapatnam.ap.gov.in/tourist-place/sub-marine-museum/" },
];

const requestPlaces = async (url, token, publish) => {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.code = response.status;
    const retry = response.headers?.get("Retry-After");
    if (error.code === 429 && retry) {
      const body = await response.json().catch(() => ({}));
      const deadline = Number.isFinite(Number(retry)) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
      if (deadline > Date.now()) {
        if (body.code === "SERVICE_LIMIT" || body.code === "PROVIDER_LIMIT") {
          sessionStorage.setItem(cooldownKey, String(deadline));
        } else {
          accountCooldown = { token, deadline };
        }
      }
    }
    throw error;
  }
  if (!response.headers?.get("Content-Type")?.includes("application/x-ndjson")) {
    publish(await response.json());
    return;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let done = false;
  try {
    while (!done) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += chunk.value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const payload = JSON.parse(line);
        publish(payload);
        done = Boolean(payload.done);
      }
    }
  } finally {
    await reader.cancel();
  }
  if (!done) throw new Error("Recommendation search interrupted");
};

const subscribe = (url, token, listener) => {
  const key = JSON.stringify([token, url]);
  let entry = recommendationInFlight.get(key);
  if (!entry) {
    entry = { listeners: new Set(), latest: null };
    entry.promise = requestPlaces(url, token, data => {
      entry.latest = data;
      for (const receive of entry.listeners) receive(data);
    }).finally(() => recommendationInFlight.delete(key));
    recommendationInFlight.set(key, entry);
  }
  entry.listeners.add(listener);
  if (entry.latest) listener(entry.latest);
  return { promise: entry.promise, unsubscribe: () => entry.listeners.delete(listener) };
};

const parseCoord = (value) => {
  const n = Number(value);
  return isFinite(n) && n !== 0 ? n : null;
};

/* ── Skeleton Card ── */
const SkeletonCard = React.memo(() => (
  <div className="rp-card rp-skeleton-card" aria-hidden="true">
    <div className="rp-skeleton-shimmer" />
  </div>
));

/* ── Place Card ── */
const PlaceCard = React.memo(({ place, index, onNavigate, onSave, savedIds }) => {
  const { t } = useTranslation();
  const isSaved = savedIds.has(place.id || index);

  const formatReviews = useCallback((reviews) => {
    if (reviews == null) return null;
    if (reviews >= 1_000_000) return `${(reviews / 1_000_000).toFixed(1)}M`;
    if (reviews >= 1_000)     return `${(reviews / 1_000).toFixed(1)}k`;
    return String(reviews);
  }, []);

  const rating   = place.rating;
  const reviews  = formatReviews(place.reviews);
  const image    = place.photo;
  const location = place.location || place.vicinity || "India";

  return (
    <div className="rp-card">
      <div className="rp-card-img-wrap">

        {/* Full-bleed image */}
        {image ? <img
          src={image}
          alt={place.name}
          className="rp-card-img"
          loading="lazy"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        /> : <span>{t("photoUnavailable")}</span>}

        {/* Cinematic gradient overlay */}
        <div className="rp-card-gradient" />

        {/* Heart Save Button */}
        {!place.source && <button
          className={`rp-save-btn${isSaved ? " saved" : ""}`}
          onClick={(e) => { e.stopPropagation(); onSave(place.id || index); }}
          aria-label={isSaved ? t("savedPlace") : t("savePlace")} disabled={isSaved}
        >
          {isSaved ? "♥" : "♡"}
        </button>}

        {/* ── Overlay Content — distance chip + name + location + footer ── */}
        <div className="rp-overlay-content">

          {/* Distance chip lives INSIDE overlay flow, above name */}
          {place.distance != null && (
            <div className="rp-distance-chip">
              📍 {place.distance} {t("kmFromYou")}
            </div>
          )}

          <h3 className="rp-card-name">{place.name}</h3>
          <p  className="rp-card-location">{location}</p>

          <div className="rp-card-footer">
            {rating != null && <div className="rp-card-rating">
              <span className="rp-star">★</span>
              <span className="rp-rating-val">
                {typeof rating === "number" ? rating.toFixed(1) : rating}
              </span>
              {reviews != null && <span className="rp-reviews">({reviews} {t("reviewCount")})</span>}
            </div>}

            {place.source ? <a className="rp-explore-btn" href={place.source} target="_blank" rel="noreferrer">
              {t("nearbyOfficialGuide")} ↗
            </a> : <button
              className="rp-explore-btn"
              onClick={() => onNavigate(place)}
            >
              {t("explore") || "Explore"} →
            </button>}
          </div>

        </div>

      </div>
    </div>
  );
});

/* ── Main Component ── */
const RecommendedPlaces = ({ userLocation, city = "" }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [providerPlaces, setPlaces]     = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);
  const [coverage,     setCoverage]     = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [savedIds,     setSavedIds]     = useState(new Set());
  const [retryKey,     setRetryKey]     = useState(0);
  const trackRef = useRef(null);

  const lat = parseCoord(userLocation?.lat);
  const lng = parseCoord(userLocation?.lng);
  const cityMode = lat == null || lng == null;
  const cityQuery = cityMode ? city.trim() : "";
  const token = localStorage.getItem("token") || "";
  const locationKey = JSON.stringify([token, cityMode ? cityQuery.toLowerCase() : [lat, lng]]);
  const previousLocation = useRef(null);
  const currentPlaces = previousLocation.current === locationKey ? providerPlaces : emptyPlaces;
  const guideMode = !currentPlaces.length && /^(visakhapatnam|vizag)$/i.test(city.trim())
    && (error === "recommendationRateLimited" || error === "recommendationLoadError");
  const places = useMemo(() => guideMode ? districtGuide.map(place => ({ ...place, location: city }))
    : currentPlaces, [city, guideMode, currentPlaces]);

  /* ── Fetch ── */
  useEffect(() => {
    if (cityMode && !cityQuery) return;
    const changed = previousLocation.current !== locationKey;
    previousLocation.current = locationKey;
    if (changed) {
      setPlaces([]); setCoverage(null); setCurrentSlide(0);
    }
    setError(null);
    setLoading(true);
    const recover = err => {
      setError(err.code === 401 || err.code === 403 ? "recommendationAuthError"
        : err.code === 429 ? "recommendationRateLimited" : "recommendationLoadError");
    };
    const deadline = Math.max(Number(sessionStorage.getItem(cooldownKey)),
      accountCooldown?.token === token ? accountCooldown.deadline : 0);
    if (!cityMode && deadline > Date.now()) {
      recover({ code: 429 });
      setLoading(false);
      return;
    }
    const url = cityMode ? `/api/places?category=places&city=${encodeURIComponent(cityQuery)}`
      : `/api/recommendations?lat=${lat}&lng=${lng}&stream=1`;
    let active = true;
    const { promise, unsubscribe } = subscribe(API_BASE + url, token, data => {
      const results = cityMode ? data.results : data.recommendations;
      const mapped = cityMode ? (results || []).map(place => ({
          id: place.id || place.placeId,
          name: place.name,
          location: place.address || place.vicinity || cityQuery,
          photo: place.image || null,
          rating: Number.isFinite(place.rating) ? place.rating : null,
          reviews: Number.isFinite(place.reviewCount) ? place.reviewCount : null,
          lat: place.lat, lng: place.lng,
        })) : results || [];
      setCurrentSlide(slide => Math.min(slide, Math.max(0, Math.ceil(mapped.length / CARDS_PER_SLIDE_DESKTOP) - 1)));
      setPlaces(mapped);
      setCoverage(data.coverage || (data.partial ? { failedQueries: 1 } : null));
      setLoading(false);
      setError(null);
    });
    promise.catch(err => {
      if (active) recover(err);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; unsubscribe(); };
  }, [lat, lng, cityQuery, cityMode, token, locationKey, retryKey]);

  /* ── Slide math ── */
  const totalSlides = useMemo(
    () => Math.ceil(places.length / CARDS_PER_SLIDE_DESKTOP),
    [places.length]
  );

  const desktopVisiblePlaces = useMemo(
    () => places.slice(
      currentSlide * CARDS_PER_SLIDE_DESKTOP,
      currentSlide * CARDS_PER_SLIDE_DESKTOP + CARDS_PER_SLIDE_DESKTOP
    ),
    [places, currentSlide]
  );

  const mobileVisiblePlaces = useMemo(
    () => places.slice(0, CARDS_MOBILE),
    [places]
  );

  const handlePrev = useCallback(
    () => setCurrentSlide((s) => Math.max(0, s - 1)), []
  );
  const handleNext = useCallback(
    () => setCurrentSlide((s) => Math.min(totalSlides - 1, s + 1)),
    [totalSlides]
  );

  const handleHeaderBtn = useCallback(() => {
    if (currentSlide === 0 && totalSlides > 1) setCurrentSlide(1);
    else navigate("/explore");
  }, [currentSlide, totalSlides, navigate]);

  const headerBtnLabel =
    currentSlide === 0 && totalSlides > 1
      ? (t("viewAll") || "View All")
      : (t("explore") || "Explore");

  const [saveNotice,setSaveNotice]=useState("");
  const saving=useRef(new Set());
  const handleSave = useCallback(async id => {
    const place=places.find(item => item.id===id);
    if (!place || saving.current.has(id) || savedIds.has(id)) return;
    saving.current.add(id);
    try {
      const result=await fetch(API_BASE+"/api/saved",{method:"POST",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+localStorage.getItem("token")},
        body:JSON.stringify({templateName:place.name,destination:place.name,places:[place]})});
      const data=await result.json();
      if(!result.ok && data.message!=="Trip already saved") throw new Error();
      setSavedIds(prev=>new Set([...prev,id])); setSaveNotice("Saved to your account.");
    } catch {setSaveNotice("Could not save this place. Please retry.");}
    finally {saving.current.delete(id);}
  },[places,savedIds]);

  const handleNavigate = useCallback((place) => {
    if (!place?.lat || !place?.lng) return;
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, []);

  if ((lat == null || lng == null) && !city) return null;

  return (
    <section className="rp-section">
      {saveNotice && <p role="status">{saveNotice}</p>}

      {/* ── Header ── */}
      <div className="rp-header">
        <div className="rp-header-left">
          <div className="rp-title-wrapper">
            <span className="rp-title-accent" />
            <div className="rp-title-group">
              <h2 className="rp-title">Recommended For You</h2>
              <p className="rp-subtitle">{cityMode || guideMode ? t("nearbyCityFallback", { city }) : t("nearbySampled")}</p>
            </div>
          </div>
        </div>

        <div className="rp-header-right">
          <div className="rp-arrows">
            <button
              className="rp-arrow"
              onClick={handlePrev}
              disabled={currentSlide === 0}
              aria-label="Previous"
            >
              ‹
            </button>
            <button
              className="rp-arrow"
              onClick={handleNext}
              disabled={currentSlide >= totalSlides - 1}
              aria-label="Next"
            >
              ›
            </button>
          </div>

          {places.length > 0 && (
            <button className="rp-view-btn" onClick={handleHeaderBtn}>
              {headerBtnLabel} →
            </button>
          )}
        </div>
      </div>

      {/* ── Error ── */}
      {error && <div className="rp-retry-state" role="status">
        <span>{t(error)}</span>
        <button type="button" onClick={() => setRetryKey(value => value + 1)}>{t("ui_retry")}</button>
      </div>}
      {!error && (coverage?.failedQueries > 0 || coverage?.providerLimited) && <p className="rp-coverage-note" role="status">{t("nearbyPartial")}</p>}
      {!error && coverage?.moreProviderResults && <span className="rp-coverage-note" title={t("nearbyLimited")} aria-label={t("nearbyLimited")} role="img">ⓘ</span>}
      {!loading && !error && places.length === 0 && <p className="rp-subtitle" role="status">{t("nearbyEmpty")}</p>}

      {/* ── Desktop Grid ── */}
      {(!error || places.length > 0) && (
        <div className="rp-grid rp-grid--desktop" ref={trackRef}>
          {loading && !places.length
            ? Array.from({ length: CARDS_PER_SLIDE_DESKTOP }).map((_, i) => (
                <SkeletonCard key={i} />
              ))
            : desktopVisiblePlaces.map((place, index) => (
                <PlaceCard
                  key={place.id || currentSlide * CARDS_PER_SLIDE_DESKTOP + index}
                  place={place}
                  index={currentSlide * CARDS_PER_SLIDE_DESKTOP + index}
                  onNavigate={handleNavigate}
                  onSave={handleSave}
                  savedIds={savedIds}
                />
              ))}
        </div>
      )}

      {/* ── Mobile Grid ── */}
      {(!error || places.length > 0) && (
        <div className="rp-grid rp-grid--mobile">
          {loading && !places.length
            ? Array.from({ length: CARDS_MOBILE }).map((_, i) => (
                <SkeletonCard key={i} />
              ))
            : mobileVisiblePlaces.map((place, index) => (
                <PlaceCard
                  key={place.id || index}
                  place={place}
                  index={index}
                  onNavigate={handleNavigate}
                  onSave={handleSave}
                  savedIds={savedIds}
                />
              ))}
        </div>
      )}

      {/* ── Pagination Dots ── */}
      {!error && totalSlides > 1 && (
        <div className="rp-dots" role="tablist">
          {Array.from({ length: totalSlides }).map((_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === currentSlide}
              className={`rp-dot${i === currentSlide ? " active" : ""}`}
              onClick={() => setCurrentSlide(i)}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
      )}

    </section>
  );
};

export default RecommendedPlaces;
