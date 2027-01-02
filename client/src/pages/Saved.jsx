import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar/Navbar";
import Sidebar from "../components/Sidebar/Sidebar";
import { API_URL } from "../config";
import { CardSkeletons } from "../components/LoadingSkeleton/LoadingSkeleton";
import "../pages/saved.css";

const Saved = () => {
  const { t } = useTranslation();
  const [savedTrips, setSavedTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const navigate = useNavigate();
  const API_BASE = API_URL;
  const token = localStorage.getItem("token");

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    setLoadError("");
    fetch(`${API_BASE}/api/saved`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => { if (!res.ok) throw new Error("Unable to load saved trips"); return res.json(); })
      .then((data) => {
        const remote = Array.isArray(data) ? data : [];
        try {
          const user = JSON.parse(localStorage.getItem("user")) || {};
          const legacy = JSON.parse(localStorage.getItem(`savedTrips_${user._id || user.id || user.email}`)) || [];
          const local = Array.isArray(legacy) ? legacy.map((trip, index) => ({ ...trip, _id: `legacy-${index}`, legacyLocal: true })) : [];
          setSavedTrips([...remote, ...local]);
        } catch { setSavedTrips(remote); }
      })
      .catch(() => { setLoadError("Unable to load saved trips. Please try again."); setSavedTrips([]); })
      .finally(() => setLoading(false));
  }, [API_BASE, token]);

  /* DELETE SAVED */
  const handleDelete = async (id) => {
    const current = savedTrips.find((trip) => trip._id === id);
    if (current?.legacyLocal) {
      const remaining = savedTrips.filter((trip) => trip._id !== id);
      setSavedTrips(remaining);
      try {
        const user = JSON.parse(localStorage.getItem("user")) || {};
        localStorage.setItem(`savedTrips_${user._id || user.id || user.email}`, JSON.stringify(remaining.filter((trip) => trip.legacyLocal).map(({ legacyLocal, _id, ...trip }) => trip)));
      } catch { /* best effort for legacy local records */ }
      return;
    }
    const res = await fetch(`${API_BASE}/api/saved/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setSavedTrips((current) => current.filter((trip) => trip._id !== id));
  };

  const filteredTrips = savedTrips.filter(trip => {
    if (filter === "drafts") return !trip.itinerary;
    if (filter === "ready") return Boolean(trip.itinerary);
    return true;
  }).sort((a, b) => sort === "name" ? String(a.templateName || a.name || a.destination || "").localeCompare(String(b.templateName || b.name || b.destination || "")) : new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));

  return (
    <div className="dashboard">
      <Sidebar isOpen={sidebarOpen} />

      {sidebarOpen && (
        <div
          className="overlay"
          onClick={() =>
            setSidebarOpen(false)
          }
        />
      )}

      <div className="main-content">

        <Navbar
          toggleSidebar={() =>
            setSidebarOpen(
              !sidebarOpen
            )
          }
        />

        <div className="saved-wrapper">

          {loadError && <p className="inline-notice" role="alert">{loadError}</p>}

          {/* HEADER */}
          <div className="saved-header">
            <div><h1>{t("ui_saved_trips")}</h1><p>{t("ui_saved_trips_description")}</p></div>
            <button className="saved-new-btn" type="button" onClick={() => navigate("/itinerary")}>+ {t("planMyTrip")}</button>
          </div>

          <div className="saved-toolbar" aria-label={t("savedFilters")}>
            <div className="saved-filters">{[["all", t("savedAll")], ["drafts", t("savedDrafts")], ["ready", t("savedReady")]].map(([id, label]) => <button key={id} type="button" className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label} <span>{id === "all" ? savedTrips.length : filteredTrips.filter(trip => id === "drafts" ? !trip.itinerary : Boolean(trip.itinerary)).length}</span></button>)}</div>
            <label>{t("sortPlaces")} <select value={sort} onChange={event => setSort(event.target.value)}><option value="recent">{t("savedRecent")}</option><option value="name">{t("savedName")}</option></select></label>
          </div>

          {/* EMPTY */}
          {loading ? <CardSkeletons count={4} /> : savedTrips.length === 0 && !loadError ? (
            <div className="empty-state">
              <h2>
                {t("ui_no_saved_trips")}
              </h2>

              <p>
                {t("ui_saved_trips_hint")}
              </p>
            </div>
          ) : (
            <div className="saved-grid">

              {filteredTrips.map(
                (trip) => (
                  <div
                    key={trip._id}
                    className="saved-card"
                  >
                    {trip.image ? <img src={trip.image} alt={trip.destination ? `${trip.destination} destination` : "Saved trip"} />
                      : <div className="saved-photo-empty">Destination photo unavailable</div>}

                    <div className="saved-content">

                      <h3>
                        {trip.templateName || trip.name || trip.destination || "Untitled Trip"}
                      </h3>

                      <p>
                        📅{" "}
                        {trip.startDate || trip.date ||
                          "N/A"}{" "}
                        {trip.time &&
                          `|  ${trip.time}`}
                      </p>

                      {trip.budget && (
                        <p>
                          💰 ₹
                          {trip.budget}
                        </p>
                      )}

                      {(trip.notes || trip.note) && (
                        <p>
                          {" "}
                          {trip.notes || trip.note}
                        </p>
                      )}

                      <div className="saved-actions">
                        {!trip.legacyLocal && trip.places?.length>0 &&
                          <a className="nav-btn" href={"/itinerary?draft="+encodeURIComponent(trip._id)}>Resume draft</a>}

                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            trip.destination || trip.templateName || trip.name || "trip"
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="nav-btn"
                        >
                          Navigate
                        </a>

                        <button
                          className="delete-btn"
                          onClick={() =>
                            handleDelete(trip._id)
                          }
                        >
                          Remove
                        </button>

                      </div>
                    </div>
                  </div>
                )
              )}

            </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default Saved;
