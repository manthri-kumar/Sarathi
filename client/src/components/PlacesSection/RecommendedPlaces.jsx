import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import "./RecommendedPlaces.css";
import { API_URL } from "../../config";

const API_BASE = API_URL;

const CARDS_PER_SLIDE_DESKTOP = 5;
const CARDS_MOBILE = 4;
// Share work across Strict Mode/route remounts without sharing one user's
// results with another account. Results are only an in-memory UI cache and
// are refreshed after a short TTL; provider data is never fabricated.
const recommendationCache = new Map();
const recommendationInFlight = new Map();
const AUTOMATIC_REFRESH_MS = 5 * 60 * 1000;
const RETRY_DELAYS_MS = [500, 1200];

const accountKey = () => {
  const token = localStorage.getItem("token") || "anonymous";
  return token.length > 18 ? `${token.slice(0, 8)}:${token.slice(-10)}` : token;
};

const requestJson = async (url, options, attempt = 0) => {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `HTTP ${response.status}`);
    error.code = response.status;
    if ((response.status === 429 || response.status >= 500) && attempt < RETRY_DELAYS_MS.length) {
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
      return requestJson(url, options, attempt + 1);
    }
    throw error;
  }
  return data;
};

const fetchRecommendations = (key, lat, lng) => {
  const existing = recommendationInFlight.get(key);
  if (existing) return existing;
  const promise = requestJson(
    `${API_BASE}/api/recommendations?lat=${lat}&lng=${lng}`,
    { headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` } }
  ).finally(() => recommendationInFlight.delete(key));
  recommendationInFlight.set(key, promise);
  return promise;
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
        <button
          className={`rp-save-btn${isSaved ? " saved" : ""}`}
          onClick={(e) => { e.stopPropagation(); onSave(place.id || index); }}
          aria-label={isSaved ? t("savedPlace") : t("savePlace")} disabled={isSaved}
        >
          {isSaved ? "♥" : "♡"}
        </button>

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

            <button
              className="rp-explore-btn"
              onClick={() => onNavigate(place)}
            >
              {t("explore") || "Explore"} →
            </button>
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

  const [places,       setPlaces]       = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);
  const [coverage,     setCoverage]     = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [savedIds,     setSavedIds]     = useState(new Set());
  const [retryKey,     setRetryKey]     = useState(0);
  const [fallbackMode, setFallbackMode] = useState(false);
  const trackRef = useRef(null);

  const lat = parseCoord(userLocation?.lat);
  const lng = parseCoord(userLocation?.lng);

  /* ── Fetch ── */
  useEffect(() => {
    let active = true;
    if (lat == null || lng == null) {
      if (!city) return;
      const query = encodeURIComponent(city);
      const key = `${accountKey()}:city:${city.trim().toLowerCase()}`;
      const cached = recommendationCache.get(key);
      if (cached && Date.now() - cached.at < AUTOMATIC_REFRESH_MS) {
        setPlaces(cached.places); setCoverage(cached.coverage); setFallbackMode(true); setError(null);
      }
      setLoading(!cached); setError(null); setFallbackMode(true);
      const pending = recommendationInFlight.get(key) || requestJson(`${API_BASE}/api/places?category=places&city=${query}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
      });
      recommendationInFlight.set(key, pending);
      pending.finally(() => recommendationInFlight.delete(key)).then(data => {
        if (!active) return;
        const results = Array.isArray(data.results) ? data.results : [];
        const mapped = results.map(place => ({
          id: place.id || place.placeId,
          name: place.name,
          location: place.address || place.vicinity || city,
          photo: place.image || null,
          rating: Number.isFinite(place.rating) ? place.rating : null,
          reviews: Number.isFinite(place.reviewCount) ? place.reviewCount : null,
          lat: place.lat, lng: place.lng, distance: place.distanceKm,
        }));
        const nextCoverage = data.partial ? { failedQueries: 1 } : null;
        recommendationCache.set(key, { at: Date.now(), places: mapped, coverage: nextCoverage });
        setPlaces(mapped); setCoverage(nextCoverage);
      }).catch(error => {
        if (active) setError(error.code === 401 || error.code === 403 ? "recommendationAuthError" : error.code === 429 ? "recommendationRateLimited" : "recommendationLoadError");
      }).finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }
    setFallbackMode(false);
    const key = `${accountKey()}:${lat.toFixed(3)},${lng.toFixed(3)}`;
    const cached = recommendationCache.get(key);
    if (cached) {
      setPlaces(cached.places); setCoverage(cached.coverage); setError(null);
    }
    const isFresh = cached && Date.now() - cached.at < AUTOMATIC_REFRESH_MS;
    setLoading(!cached);
    setError(null);
    // Fresh cards stay visible. A stale cache refreshes in the background.
    if (isFresh && !retryKey) return () => { active = false; };
    fetchRecommendations(key, lat, lng).then(data => {
      if (!active) return;
      const nextPlaces = Array.isArray(data.recommendations) ? data.recommendations : [];
      const nextCoverage = data.coverage || null;
      recommendationCache.set(key, { at: Date.now(), places: nextPlaces, coverage: nextCoverage });
      setPlaces(nextPlaces); setCoverage(nextCoverage); setError(null);
    }).catch(err => {
      if (!active) return;
      console.error("[REC] Fetch failed:", err.message);
      setError(err.code === 401 || err.code === 403 ? "recommendationAuthError"
        : err.code === 429 ? "recommendationRateLimited" : "recommendationLoadError");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [lat, lng, city, retryKey]);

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
              <p className="rp-subtitle">{fallbackMode ? t("nearbyCityFallback", { city }) : t("nearby150")}</p>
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
      {!error && coverage?.failedQueries > 0 && <p className="rp-coverage-note" role="status">{t("nearbyPartial")}</p>}
      {!error && coverage?.moreProviderResults && <span className="rp-coverage-note" title={t("nearbyLimited")} aria-label={t("nearbyLimited")} role="img">ⓘ</span>}
      {!loading && !error && places.length === 0 && <p className="rp-subtitle" role="status">{t("nearbyEmpty")}</p>}

      {/* ── Desktop Grid ── */}
      {!error && (
        <div className="rp-grid rp-grid--desktop" ref={trackRef}>
          {loading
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
      {!error && (
        <div className="rp-grid rp-grid--mobile">
          {loading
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
