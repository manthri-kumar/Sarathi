import { useTranslation as useUiTranslation } from "react-i18next";
import React, { useEffect, useState, useCallback } from "react";
import axios from "axios";
import Navbar from "../components/Navbar/Navbar";
import Sidebar from "../components/Sidebar/Sidebar";
import "../pages/mytrips.css";
import { API_URL } from "../config";

import PrivateJourney, { TravelPassport } from "../components/PrivateJourney";
import { CardSkeletons } from "../components/LoadingSkeleton/LoadingSkeleton";
const enabled = process.env.REACT_APP_PRIVATE_JOURNEYS === "true";

const MyTrips = () => {
  const { t: ui } = useUiTranslation();
  const [journal,setJournal] = useState(null);
  const [version,setVersion] = useState(0);
  const [trips, setTrips] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [expandedTripId, setExpandedTripId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  const token = localStorage.getItem("token");

  /* LOAD TRIPS */
  const fetchTrips = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const res = await axios.get(
        `${API_URL}/api/trips`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      /**
       * GET /api/trips (server/routes/triproutes.js) returns
       * `{ trips: [...] }`, not a bare array — the previous
       * `setTrips(res.data || [])` stored the whole response object as
       * `trips`. `{trips:[...]}` is truthy so `|| []` never applied, and
       * `.length` on that object is `undefined` (not `0`), so the code
       * skipped the "No Trips Yet" branch and called `.map()` directly
       * on the object, which is what threw `trips.map is not a
       * function` and blanked the page.
       *
       * Fixed to read the actual `trips` array off the response, with a
       * plain-array fallback for robustness, and anything else treated
       * as an unexpected shape rather than silently guessed at.
       */
      let list;
      if (Array.isArray(res.data?.trips)) {
        list = res.data.trips;
      } else if (Array.isArray(res.data)) {
        list = res.data;
      } else {

        setError("Something went wrong loading your trips. Please try again.");
        list = [];
      }

      setTrips(list);
    } catch (err) {

      setTrips([]);
      const status = err.response?.status;
      if (status === 401 || status === 403) {
        setError("Please sign in again to view your trips.");
      } else {
        setError("Unable to load your trips. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchTrips();
    } else {
      setLoading(false);
      setError("Please sign in to view your trips.");
    }
  }, [token, fetchTrips]);

  /* DELETE */
  const handleDelete = async (id) => {
    if (!window.confirm("Delete this trip and any private journal? This cannot be undone.")) return;
    try {
      await axios.delete(
        `${API_URL}/api/trips/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setVersion(v=>v+1);
      fetchTrips();
    } catch (error) {
      setSaveMessage("Could not delete the trip. Retry.");
    }
  };

  const handleSavePage = async (trip) => {
    setSaveMessage("");
    try {
      await axios.post(`${API_URL}/api/saved`, {
        name: trip.name, destination: trip.destination, places: trip.places,
        travellers: trip.travellers, startDate: trip.startDate || trip.date,
        endDate: trip.endDate, itinerary: trip.itinerary, budget: trip.budget,
        note: trip.note, image: trip.image,
      }, { headers: { Authorization: `Bearer ${token}` } });
      setSaveMessage("Trip saved to your account.");
    } catch (error) {
      setSaveMessage(error.response?.status === 400 ? "This trip is already saved." : "Could not save this trip. Please try again.");
    }
  };

  /* EDIT SAVE */
  const saveEdit = async () => {
    try {
      await axios.put(
        `${API_URL}/api/trips/${editingTrip._id}`,
        {
          name: editingTrip.name,
          destination: editingTrip.destination,
          date: editingTrip.date,
          time: editingTrip.time,
          budget: editingTrip.budget,
          note: editingTrip.note
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setEditingTrip(null);
      fetchTrips();
    } catch (error) {
      setSaveMessage("Could not update the trip. Check the details and retry.");
    }
  };

  /* STATUS */
  const getStatus = (trip) => {
    const start = trip.startDate || trip.date;
    if (!start) return "Undated";
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    return start > today ? "Upcoming" : (trip.endDate || start) < today ? "Past dates" : "Scheduled";
  };

  return (
    <div className="dashboard">
      <Sidebar isOpen={sidebarOpen} />

      {sidebarOpen && (
        <div
          className="overlay"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="main-content">

        <Navbar
          toggleSidebar={() =>
            setSidebarOpen(!sidebarOpen)
          }
        />

        <div className="mytrips-wrapper">

          <div className="mytrips-header">
            <h1>{ui("ui_my_trips")}</h1>
            <p>
              Manage and revisit your saved journeys
            </p>
          </div>
          {enabled && token && <TravelPassport token={token} version={version}/>}
          {saveMessage && <p className="inline-notice" role="status">{saveMessage}</p>}

          {loading ? (
            <CardSkeletons count={3} />
          ) : error ? (
            <div className="empty-state">
              <h2>{ui("ui_unable_to_load_trips")}</h2>
              <p>{error}</p>
              <button
                className="edit-btn"
                style={{ marginTop: "16px", display: "inline-flex", width: "auto", padding: "12px 28px" }}
                onClick={fetchTrips}
              >{ui("ui_retry")}</button>
            </div>
          ) : !Array.isArray(trips) || trips.length === 0 ? (
            <div className="empty-state">
              <h2>{ui("ui_no_trips_yet")}</h2>
            </div>
          ) : (
            <div className="trips-grid">

              {trips.map((trip) => (
                <div
                  id={"trip-"+trip._id} key={trip._id}
                  className="trip-card"
                >
                  {trip.image ? <img src={trip.image} alt={trip.name ? `${trip.name} destination` : "Trip destination"} />
                    : <div className="trip-photo-empty">Destination photo unavailable</div>}

                  <div className="trip-content">

                    <span
                      className={`status ${getStatus(
                        trip
                      ).toLowerCase()}`}
                    >
                      {getStatus(trip)}
                    </span>

                    <h3>{trip.name || trip.destination || "Saved trip"}</h3>

                    {trip.destination && <p>📍 {trip.destination}</p>}

                    <p>
                      📅 {trip.date || "N/A"}{" "}
                      {trip.time &&
                        `| ⏰ ${trip.time}`}
                    </p>

                    {trip.budget && (
                      <p>
                        💰 ₹{trip.budget}
                      </p>
                    )}

                    {trip.note && (
                      <p>
                        📝 {trip.note}
                      </p>
                    )}

                    {(trip.places?.length > 0 || trip.itinerary?.schedule?.length > 0) && (
                      <>
                        <button className="trip-details-toggle" aria-expanded={expandedTripId === trip._id} onClick={() => setExpandedTripId(expandedTripId === trip._id ? null : trip._id)}>
                          {expandedTripId === trip._id ? "Hide trip details" : "View trip details"}
                        </button>
                        {expandedTripId === trip._id && <div className="trip-details">
                          {trip.startDate && <p>{trip.startDate}{trip.endDate ? ` → ${trip.endDate}` : ""} · {trip.travellers || 1} traveller(s)</p>}
                          {trip.itinerary?.feasibilityNote && <p>{trip.itinerary.feasibilityNote}</p>}
                          {trip.itinerary?.schedule?.length > 0 ? trip.itinerary.schedule.map((day) => <section key={day.day}>
                            <h4>Day {day.day}{day.date ? ` · ${day.date}` : ""}</h4>
                            <ul>{(day.slots || []).map((slot, index) => <li key={index}>{slot.start || slot.time} {slot.place?.name || "Place"}{slot.end ? ` – ${slot.end}` : ""}</li>)}</ul>
                          </section>) : <ul>{trip.places.map((place, index) => <li key={place.placeId || index}>{place.name || "Place"}</li>)}</ul>}
                        </div>}
                      </>
                    )}

                    {enabled && <>
                      <button className="trip-details-toggle" aria-expanded={journal===trip._id} onClick={()=>setJournal(journal===trip._id ? null : trip._id)}>
                        {journal===trip._id ? "Close journey" : "Journey mode"}
                      </button>
                      {journal===trip._id && <PrivateJourney trip={trip} token={token} refresh={()=>setVersion(v=>v+1)}/>}
                    </>}
                    <div className="trip-actions">
                      {trip.places?.length>0 && <a className="edit-btn" href={"/itinerary?trip="+encodeURIComponent(trip._id)}>Edit itinerary</a>}

                      <button
                        className="edit-btn"
                        onClick={() =>
                          setEditingTrip(trip)
                        }
                      >{ui("ui_edit")}</button>

                      <button
                        className="delete-btn"
                        onClick={() =>
                          handleDelete(
                            trip._id
                          )
                        }
                      >{ui("ui_delete")}</button>

                      <button
                        className="save-btn"
                        onClick={() =>
                          handleSavePage(
                            trip
                          )
                        }
                      >{ui("ui_save")}</button>

                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          trip.destination || trip.places?.[0]?.city || trip.name || "India"
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="nav-btn"
                      >
                        Navigate
                      </a>

                    </div>
                  </div>
                </div>
              ))}

            </div>
          )}

          {/* EDIT MODAL */}
          {editingTrip && (
            <div className="modal" role="presentation">
              <div
                className="modal-box"
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-trip-title"
              >

                <h2 id="edit-trip-title">{ui("ui_edit_trip")}</h2>

                <label htmlFor="edit-trip-name">{ui("ui_trip_name")}</label>
                <input id="edit-trip-name" value={editingTrip.name || ""} onChange={(e) => setEditingTrip({ ...editingTrip, name: e.target.value })} />

                <label htmlFor="edit-trip-destination">{ui("ui_destination")}</label>
                <input id="edit-trip-destination" value={editingTrip.destination || ""} onChange={(e) => setEditingTrip({ ...editingTrip, destination: e.target.value })} />

                <label htmlFor="edit-trip-date">{ui("ui_date")}</label>
                <input
                  id="edit-trip-date"
                  type="date"
                  value={
                    editingTrip.date || ""
                  }
                  onChange={(e) =>
                    setEditingTrip({
                      ...editingTrip,
                      date:
                        e.target.value
                    })
                  }
                />

                <label htmlFor="edit-trip-time">{ui("ui_time")}</label>
                <input
                  id="edit-trip-time"
                  type="time"
                  value={
                    editingTrip.time || ""
                  }
                  onChange={(e) =>
                    setEditingTrip({
                      ...editingTrip,
                      time:
                        e.target.value
                    })
                  }
                />

                <label htmlFor="edit-trip-budget">{ui("ui_budget")}</label>
                <input
                  id="edit-trip-budget"
                  type="number"
                  placeholder="Budget"
                  value={
                    editingTrip.budget ||
                    ""
                  }
                  onChange={(e) =>
                    setEditingTrip({
                      ...editingTrip,
                      budget:
                        e.target.value
                    })
                  }
                />

                <label htmlFor="edit-trip-notes">{ui("ui_notes")}</label>
                <textarea
                  id="edit-trip-notes"
                  placeholder={ui("ui_notes")}
                  value={
                    editingTrip.note || ""
                  }
                  onChange={(e) =>
                    setEditingTrip({
                      ...editingTrip,
                      note:
                        e.target.value
                    })
                  }
                />

                <div className="modal-actions">

                  <button
                    onClick={saveEdit}
                  >{ui("ui_save")}</button>

                  <button
                    onClick={() =>
                      setEditingTrip(null)
                    }
                  >{ui("ui_cancel")}</button>

                </div>

              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default MyTrips;
