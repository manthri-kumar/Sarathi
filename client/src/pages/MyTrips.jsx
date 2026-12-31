import React, { useEffect, useState, useCallback } from "react";
import axios from "axios";
import Navbar from "../components/Navbar/Navbar";
import Sidebar from "../components/Sidebar/Sidebar";
import "../pages/mytrips.css";
import { API_URL } from "../config";

const MyTrips = () => {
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
        console.error("[MyTrips] Unexpected /api/trips response shape:", res.data);
        setError("Something went wrong loading your trips. Please try again.");
        list = [];
      }

      setTrips(list);
    } catch (err) {
      console.log(err);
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
    try {
      await axios.delete(
        `${API_URL}/api/trips/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      fetchTrips();
    } catch (error) {
      console.log(error);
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
      console.log(error);
    }
  };

  /* STATUS */
  const getStatus = (trip) => {
    if (!trip.date) return "Upcoming";

    const tripDate = new Date(
      `${trip.date} ${trip.time || "00:00"}`
    );

    return tripDate > new Date()
      ? "Upcoming"
      : "Completed";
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
            <h1>My Trips </h1>
            <p>
              Manage and revisit your saved journeys
            </p>
          </div>
          {saveMessage && <p className="inline-notice" role="status">{saveMessage}</p>}

          {loading ? (
            <div className="empty-state">
              <h2>Loading...</h2>
            </div>
          ) : error ? (
            <div className="empty-state">
              <h2>Unable to Load Trips</h2>
              <p>{error}</p>
              <button
                className="edit-btn"
                style={{ marginTop: "16px", display: "inline-flex", width: "auto", padding: "12px 28px" }}
                onClick={fetchTrips}
              >
                Retry
              </button>
            </div>
          ) : !Array.isArray(trips) || trips.length === 0 ? (
            <div className="empty-state">
              <h2>No Trips Yet</h2>
            </div>
          ) : (
            <div className="trips-grid">

              {trips.map((trip) => (
                <div
                  key={trip._id}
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

                    <div className="trip-actions">

                      <button
                        className="edit-btn"
                        onClick={() =>
                          setEditingTrip(trip)
                        }
                      >
                        Edit
                      </button>

                      <button
                        className="delete-btn"
                        onClick={() =>
                          handleDelete(
                            trip._id
                          )
                        }
                      >
                        Delete
                      </button>

                      <button
                        className="save-btn"
                        onClick={() =>
                          handleSavePage(
                            trip
                          )
                        }
                      >
                        Save
                      </button>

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

                <h2 id="edit-trip-title">Edit Trip</h2>

                <label htmlFor="edit-trip-name">Trip name</label>
                <input id="edit-trip-name" value={editingTrip.name || ""} onChange={(e) => setEditingTrip({ ...editingTrip, name: e.target.value })} />

                <label htmlFor="edit-trip-destination">Destination</label>
                <input id="edit-trip-destination" value={editingTrip.destination || ""} onChange={(e) => setEditingTrip({ ...editingTrip, destination: e.target.value })} />

                <label htmlFor="edit-trip-date">Date</label>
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

                <label htmlFor="edit-trip-time">Time</label>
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

                <label htmlFor="edit-trip-budget">Budget (₹)</label>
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

                <label htmlFor="edit-trip-notes">Notes</label>
                <textarea
                  id="edit-trip-notes"
                  placeholder="Notes"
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
                  >
                    Save
                  </button>

                  <button
                    onClick={() =>
                      setEditingTrip(null)
                    }
                  >
                    Cancel
                  </button>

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
