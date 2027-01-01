import { useState, useEffect } from "react";
import "./PlacesSection.css";
import { useTranslation } from "react-i18next";


/**
 * Concise, general destination descriptions used to enrich the
 * "Most Popular Places" details modal. Only covers the four
 * built-in default destinations — if a destination passed in via
 * the `places` prop already carries its own `description` /
 * `bestTime` / `timeRequired` / `entryFee`, that real data is
 * preferred over anything here (see mergedDetailsFor below).
 * Fields with no reliable specific value use neutral fallback
 * labels rather than invented precision.
 */
const POPULAR_PLACE_DETAILS = {};

/**
 * Merges a destination object with its known details. Real data
 * already present on the destination (e.g. if it came from the
 * backend via the `places` prop) always wins over the static map
 * above — this only fills gaps, never overwrites actual data.
 */
const mergedDetailsFor = (destination) => {
  const fallback = POPULAR_PLACE_DETAILS[destination?.name] || {};
  return {
    description: destination.description || fallback.description || "Information varies — check locally for the latest details.",
    bestTime: destination.bestTime || fallback.bestTime || "Check locally",
    timeRequired: destination.timeRequired || fallback.timeRequired || "Varies",
    entryFee: destination.entryFee || fallback.entryFee || "Check with venue",
  };
};

const PlacesSection = ({
  places = [],
  subtitle,
  title,
}) => {
  const { t } = useTranslation();

  const [selectedDestination, setSelectedDestination] = useState(null);

  /* Escape-to-close + background scroll lock while the modal is open.
     Cleans up on close/unmount so it never leaks into the rest of the page. */
  useEffect(() => {
    if (!selectedDestination) return undefined;

    const onKeyDown = (e) => {
      if (e.key === "Escape") setSelectedDestination(null);
    };

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedDestination]);

  const destinationData = places || [];

  const handleNavigate = (destination) => {
    if (!destination?.lat || !destination?.lng) {
      alert("Location coordinates unavailable");
      return;
    }

    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}`,
      "_blank"
    );
  };

  const handleOpenInMapsFromModal = () => {
    if (!selectedDestination) return;
    handleNavigate(selectedDestination);
    setSelectedDestination(null);
  };

  const modalDetails = selectedDestination ? mergedDetailsFor(selectedDestination) : null;

  return (
    <section className="destinations-showcase">

      <div className="destinations-header">

  <div className="destinations-title-wrapper">

    <span className="destinations-title-accent" />

    <div className="destinations-title-group">
      <h2>{title || t("popularPlaces")}</h2>
      <p>{subtitle || "Places returned by the location provider"}</p>
    </div>

  </div>

  

</div>

      {destinationData.length === 0 && <p role="status">No verified places found here. Try another city or check again later.</p>}
      <div className="destinations-grid">

        {destinationData.map((destination, index) => {

          const image = destination.image;

          const location =
            destination.location ||
            destination.address || destination.vicinity || "Address unavailable";

          const rating = destination.rating;

          const reviews = destination.reviewCount ?? destination.reviews;

          const badge = null;

          return (

            <div
              key={destination.placeId || destination.id || index}
              className="destination-card"
            >

              <div className="destination-image">

                {image ? <img
                  src={image} loading="lazy"
                  alt={destination.name}
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                /> : <span className="destination-image-placeholder">Photo unavailable</span>}

                <div className="image-fade"></div>

                {badge && <span
                  className={`destination-badge ${
                    index === 0
                      ? "trending"
                      : index === 1
                      ? "popular"
                      : index === 2
                      ? "toprated"
                      : "bestforyou"
                  }`}
                >
                  {badge}
                </span>}

                <div className="destination-content">

                  <h3>
                    {destination.name}
                  </h3>

                  <p>
                    {location}
                  </p>

                  <div className="destination-footer">

                    {rating != null && <div className="destination-rating">⭐ {rating}{reviews != null && <span> ({reviews})</span>}</div>}

                    <button
                      className="explore-btn"
                      onClick={() =>
                        setSelectedDestination(destination)
                      }
                    >
                      Explore →
                    </button>

                  </div>

                </div>

              </div>

            </div>

          );
        })}

      </div>

      {/* ── Most Popular Places details modal ──
          Independent of PlanMyTrip's Itinerary.jsx modal — no shared
          state (plan / addToPlan / itinerary), so PlanMyTrip behavior
          is entirely unaffected by this. */}
      {selectedDestination && (
        <div
          className="popular-place-modal-backdrop"
          onClick={() => setSelectedDestination(null)}
        >
          <div
            className="popular-place-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="popular-place-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="popular-place-modal-content">

              <div className="popular-place-modal-image">
                {selectedDestination.image ? <img
                  src={selectedDestination.image}
                  alt={`View of ${selectedDestination.name}`}
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                /> : <span>Photo unavailable</span>}
                <div className="popular-place-modal-image-fade" />
                <button
                  className="popular-place-modal-close"
                  onClick={() => setSelectedDestination(null)}
                  aria-label="Close destination details"
                >
                  ✕
                </button>
              </div>

              <div className="popular-place-modal-info">
                <h3 id="popular-place-modal-title" className="popular-place-modal-name">
                  {selectedDestination.name}
                </h3>
                <p className="popular-place-modal-location">
                  {selectedDestination.location || selectedDestination.address || selectedDestination.vicinity || "Address unavailable"}
                </p>

                <div className="popular-place-modal-rating">
                  {selectedDestination.rating != null && <span>⭐ {selectedDestination.rating}</span>}
                  {(selectedDestination.reviewCount ?? selectedDestination.reviews) != null && <span className="popular-place-modal-reviews">({selectedDestination.reviewCount ?? selectedDestination.reviews} reviews)</span>}
                  {selectedDestination.badge && <span className="popular-place-modal-badge">{selectedDestination.badge}</span>}
                </div>

                <p className="popular-place-modal-description">
                  {modalDetails.description}
                </p>

                <div className="popular-place-modal-info-grid">
                  <div className="popular-place-modal-info-card">
                    <span className="popular-place-modal-info-label">Best Time to Visit</span>
                    <span className="popular-place-modal-info-value">{modalDetails.bestTime}</span>
                  </div>
                  <div className="popular-place-modal-info-card">
                    <span className="popular-place-modal-info-label">Time Required</span>
                    <span className="popular-place-modal-info-value">{modalDetails.timeRequired}</span>
                  </div>
                  <div className="popular-place-modal-info-card">
                    <span className="popular-place-modal-info-label">Entry Fee</span>
                    <span className="popular-place-modal-info-value">{modalDetails.entryFee}</span>
                  </div>
                </div>

                <div className="popular-place-modal-actions">
                  <button
                    className="popular-place-modal-cancel"
                    onClick={() => setSelectedDestination(null)}
                  >
                    Close
                  </button>
                  <button
                    className="popular-place-modal-map-btn"
                    onClick={handleOpenInMapsFromModal}
                  >
                    Open in Google Maps →
                  </button>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

    </section>
  );
};

export default PlacesSection;
