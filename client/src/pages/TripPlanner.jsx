import { useEffect, useState } from "react";
import "./TripPlanner.css";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import { API_URL } from "../config";
import { applyTripAlternative } from "../services/tripPlannerForm";
export default function TripPlanner() {
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    origin: "",
    destination: "",
    days: "",
    travellers: "",
    budget: "",
    transport: "train",
    hotelType: "budget",
    roundTrip: true,
    startDate: "",
    endDate: ""
  });

  const [result, setResult] = useState(null);
  useEffect(() => { setResult(null); }, [form]);

  const generateTrip = async (nextForm = form) => {
    try {
      setLoading(true);
      setError("");

     const res = await fetch(
  `${API_URL}/api/trip-planner/generate`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("token") || ""}`
    },
    body: JSON.stringify(nextForm)
  }
);

      if (!res.ok) {
        const failure = await res.json().catch(() => null);
        throw new Error(failure?.message || `Trip planner request failed with status ${res.status}`);
      }

      const data = await res.json();
      let research = null;
      const token = localStorage.getItem("token");
      if (token) {
        const researchRes = await fetch(`${API_URL}/api/trip-planner/research`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(nextForm),
        });
        if (researchRes.ok) research = await researchRes.json();
      }
      setResult({ ...data, research });
    } catch (err) {
      console.error("Trip planner request failed");
      setError(err.message || "We could not generate your trip. Please check your details and try again.");
    } finally {
      setLoading(false);
    }
  };

 return (
  <>
    <Sidebar isOpen={sidebarOpen} />

    {sidebarOpen && (
      <div
        className="overlay"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
    )}

    <div className="main-content">

      <Navbar toggleSidebar={() => setSidebarOpen((open) => !open)} />

<div className="trip-page">
      <div className="trip-header">
        <h1>Sarathi Trip Planner</h1>
        <p>
          Plan your perfect trip within your
          budget with an illustrative cost estimate
        </p>
      </div>

      <div className="trip-form-card">

        <div className="trip-grid">
          <div>
            <label htmlFor="trip-origin">Origin city</label>
            <input id="trip-origin" className="trip-input" placeholder="Visakhapatnam" value={form.origin}
              onChange={(e) => setForm({ ...form, origin: e.target.value })} />
          </div>

          <div>
            <label htmlFor="trip-destination">Destination</label>
            <input
              id="trip-destination"
              className="trip-input"
              placeholder="Kerala"
              value={form.destination}
              onChange={(e) =>
                setForm({
                  ...form,
                  destination: e.target.value
                })
              }
            />
          </div>

          <div>
            <label htmlFor="trip-days">Days</label>
            <input
              id="trip-days"
              className="trip-input"
              type="number"
              value={form.days}
              onChange={(e) =>
                setForm({
                  ...form,
                  days: e.target.value
                })
              }
            />
          </div>

          <div><label htmlFor="trip-start">Start date</label><input id="trip-start" className="trip-input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
          <div><label htmlFor="trip-end">End date</label><input id="trip-end" className="trip-input" type="date" min={form.startDate || undefined} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>

          <div>
            <label htmlFor="trip-travellers">Travellers</label>
            <input
              id="trip-travellers"
              className="trip-input"
              type="number"
              value={form.travellers}
              onChange={(e) =>
                setForm({
                  ...form,
                  travellers: e.target.value
                })
              }
            />
          </div>

          <div>
            <label htmlFor="trip-budget">Budget (₹)</label>
            <input
              id="trip-budget"
              className="trip-input"
              type="number"
              value={form.budget}
              onChange={(e) =>
                setForm({
                  ...form,
                  budget: e.target.value
                })
              }
            />
          </div>

          <div>
            <label htmlFor="trip-transport">Transport</label>
            <select
              id="trip-transport"
              className="trip-input"
              value={form.transport}
              onChange={(e) =>
                setForm({
                  ...form,
                  transport: e.target.value
                })
              }
            >
              <option value="bus">Bus</option>
              <option value="train">Train</option>
              <option value="car">Car</option>
              <option value="bike">Bike</option>
              <option value="flight">Flight</option>
            </select>
          </div>

          <div>
            <label htmlFor="trip-hotel-type">Hotel Type</label>
            <select
              id="trip-hotel-type"
              className="trip-input"
              value={form.hotelType}
              onChange={(e) =>
                setForm({
                  ...form,
                  hotelType: e.target.value
                })
              }
            >
              <option value="budget">Budget</option>
              <option value="standard">Standard</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>

          <div>
            <label htmlFor="round-trip">Return journey</label>
            <input id="round-trip" type="checkbox" checked={form.roundTrip} onChange={(e) => setForm({ ...form, roundTrip: e.target.checked })} />
          </div>

        </div>

        <button
          className="generate-btn"
          onClick={() => generateTrip()}
          disabled={loading}
        >
          {loading
            ? "Generating..."
            : "Estimate Trip"}
        </button>

      </div>

      {error && (
        <div className="planner-error" role="alert">
          {error}
        </div>
      )}

      {result?.budget && (
        <div className="budget-card">

          <h2>Estimated Budget</h2>
          <p>These are planning allowances, not live fares or hotel quotes.</p>

          <div className="budget-row">
            <span>Hotel</span>
            <span>
              ₹{result.budget.hotel?.toLocaleString()}
            </span>
          </div>

          <div className="budget-row">
            <span>Food</span>
            <span>
              ₹{result.budget.food?.toLocaleString()}
            </span>
          </div>

          <div className="budget-row">
            <span>Transport ({form.transport})</span>
            <span>
              ₹{result.budget.transport?.toLocaleString()}
            </span>
          </div>

          <div className="budget-row">
            <span>🎟 Activities</span>
            <span>
              ₹{result.budget.activities?.toLocaleString()}
            </span>
          </div>
          <div className="budget-row"><span>Local transport</span><span>₹{result.budget.localTransport?.toLocaleString()}</span></div>
          <div className="budget-row"><span>Parking allowance</span><span>₹{result.budget.parking?.toLocaleString()}</span></div>
          <div className="budget-row"><span>Contingency</span><span>₹{result.budget.contingency?.toLocaleString()}</span></div>

          <div className="budget-total">
            <span>Total Cost</span>
            <span>
              ₹{result.budget.used?.toLocaleString()}
            </span>
          </div>
          <p>Per traveller: ₹{result.budget.perPerson?.toLocaleString()} · Per day: ₹{result.budget.perDay?.toLocaleString()} · Planning range: ₹{result.budget.range?.low?.toLocaleString()}–₹{result.budget.range?.high?.toLocaleString()}</p>
          {result.budget.route && <p>Origin to destination: {result.budget.route.distanceKm} km ({result.budget.route.estimated ? "approximate road distance" : "provider route distance"}).</p>}

          <div className="budget-total" role="status">
            <span>{result.budget.remaining < 0 ? "Over budget by" : "Estimated remaining"}</span>
            <span>
              ₹{Math.abs(result.budget.remaining)?.toLocaleString()}
            </span>
          </div>
          {result.budget.remaining < 0 && <p>The current estimate exceeds your budget. These alternatives recalculate the trip:</p>}
          {result.budget.alternatives?.length > 0 && <div>{result.budget.alternatives.map((option) => <button key={option.label} type="button" onClick={() => {
            const next = applyTripAlternative(form, option.changes);
            setForm(next);
            generateTrip(next);
          }}>{option.label}: about ₹{option.estimatedTotal.toLocaleString()} {option.withinBudget ? "(estimated within budget)" : "(still over budget)"}</button>)}</div>}
          {result.budget.assumptions?.length > 0 && <ul>{result.budget.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>}

        </div>
      )}

      {result?.research && (
        <div className="budget-card research-summary" aria-live="polite">
          <h2>Research status</h2>
          <p>{result.research.status === "complete" ? "Source-backed research is available for this plan." : "Research is partial; review the listed sources and assumptions."}</p>
          {result.research.sources?.length > 0 && (
            <ul>
              {result.research.sources.slice(0, 5).map((source) => (
                <li key={source.sourceId}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>
              ))}
            </ul>
          )}
        </div>
      )}

     {result?.itinerary?.length > 0 && (
  <div className="trip-itinerary-card">

    <h2>📍 Estimated Visit Schedule</h2>
    <p role="status">{result.feasibilityNote}</p>
    {result.unscheduled?.length > 0 && <p role="alert">Could not fit: {result.unscheduled.map((item) => item.place.name).join(", ")}</p>}

    {result.itinerary.map((day) => (

      <div
        key={day.day}
        className="day-itinerary"
      >

        <h3>Day {day.day}{day.date ? ` · ${day.date}` : ""}</h3>

        <div className="trip-places-grid">

          {day.slots.map((slot, index) => <div className="trip-place-card" key={slot.place.placeId || index}>
            {slot.place.image && <img src={slot.place.image} alt={slot.place.name} />}
            <div className="trip-place-content">
              <span className="time-badge">{slot.start}–{slot.end}</span>
              <h4>{slot.place.name}</h4>
              {slot.place.placeId && <a href={`https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(slot.place.placeId)}`}
                target="_blank" rel="noreferrer">Open location in Maps</a>}
              {slot.place.rating != null && <p>⭐ {slot.place.rating}</p>}
              <p>Travel: {slot.travelMinutes} min ({slot.travelSource === "google_distance_matrix" ? "provider" : "estimate"})</p>
              <p>{slot.timingNote}</p>
            </div>
          </div>)}

        </div>

      </div>

    ))}

  </div>
)}
      </div> {/* trip-page */}

    </div> {/* main-content */}

  </>
);
}
