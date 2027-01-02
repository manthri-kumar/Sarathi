import { useTranslation as useUiTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import "./TripPlanner.css";
import QuoteBreakdown from "../components/ChatPanel/QuoteBreakdown";
import ReportIssue from "../components/ReportIssue";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import { API_URL } from "../config";
export default function TripPlanner() {
  const { t: ui } = useUiTranslation();
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    mode:"destination", interest:"", rooms:"", flexibleDates:false, compareTransport:"", compareHotel:"",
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
  const pending = useRef();
  const [manual,setManual] = useState({label:"",amount:""});
  const [comparison,setComparison] = useState(null);
  useEffect(() => {
    setResult(null); setComparison(null); setError(""); setLoading(false);
    return () => pending.current?.abort();
  }, [form,manual]);
  async function compare() {
    pending.current?.abort();
    const controller = pending.current = new AbortController();
    setLoading(true); setError(""); setComparison(null);
    try {
      const response = await fetch(API_URL+"/api/pricing/compare",{
        method:"POST",signal:controller.signal,
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+localStorage.getItem("token")},
        body:JSON.stringify({...form,compareDestinations:true,
          rooms:form.hotelType==="none" || +form.days===1 ? undefined : form.rooms,
          manualExpenses:manual.amount!=="" ? [manual] : []})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Comparison unavailable. Check the details and try again.");
      if (!controller.signal.aborted) setComparison(data);
    } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }

  const generateTrip = async (nextForm = form) => {
    pending.current?.abort();
    const controller = pending.current = new AbortController();
    try {
      setLoading(true);
      setError("");

      const days = Number(nextForm.days);
      const travellers = Number(nextForm.travellers);
      const budget = Number(nextForm.budget);
      if (!nextForm.destination.trim() || !Number.isInteger(days) || days < 1 || days > 14 ||
        !Number.isInteger(travellers) || travellers < 1 || travellers > 50 ||
        nextForm.budget === "" || !Number.isFinite(budget) || budget < 0) {
        throw new Error("Enter a destination, 1–14 days, 1–50 travellers and a non-negative budget.");
      }
      if (nextForm.startDate || nextForm.endDate) {
        const start = Date.parse(`${nextForm.startDate}T00:00:00Z`);
        const end = Date.parse(`${nextForm.endDate}T00:00:00Z`);
        if (!Number.isFinite(start) || !Number.isFinite(end) || Math.round((end - start) / 86400000) + 1 !== days) {
          throw new Error("Start and end dates must cover the selected number of days.");
        }
      }

     const res = await fetch(
  `${API_URL}/api/trip-planner/generate`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("token") || ""}`
    },
    signal:controller.signal,
    body: JSON.stringify({...nextForm,rooms:nextForm.hotelType==="none" || days===1 ? undefined : nextForm.rooms})
  }
);

      if (!res.ok) {
        const failure = await res.json().catch(() => null);
        throw new Error(failure?.message || failure?.error || `Trip planner request failed with status ${res.status}`);
      }

      const data = await res.json();
      let research = null;
      const token = localStorage.getItem("token");
      if (token) {
        try {
          const researchRes = await fetch(`${API_URL}/api/trip-planner/research`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            signal:controller.signal, body: JSON.stringify(nextForm),
          });
          if (researchRes.ok) research = await researchRes.json();
        } catch {
          // Research adds context, but the completed visit schedule must remain usable.
        }
      }
      if (!controller.signal.aborted) setResult({ ...data, research });
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err.message || "We could not generate your trip. Please check your details and try again.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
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
        <h1>{ui("ui_budget_explorer")}</h1>
        <p>
          {ui("ui_choose_a_destination_or_start_with_your_budget")} {ui("ui_only_verified_prices_count_toward_the_trip_total")}
        </p>
      </div>

      <div className="trip-form-card">
        <div className="budget-mode">{[["destination","ui_budget_destination_mode"],["budget","ui_budget_find_mode"]].map(([value,label])=>
          <button key={value} aria-pressed={form.mode===value} onClick={()=>setForm({...form,mode:value,destination:""})}>{ui(label)}</button>)}</div>

        <div className="trip-grid">
          <div>
            <label htmlFor="trip-origin">{ui("ui_origin_city")}</label>
            <input id="trip-origin" className="trip-input" placeholder="Visakhapatnam" value={form.origin}
              onChange={(e) => setForm({ ...form, origin: e.target.value })} />
          </div>

          <div>
            <label htmlFor="trip-destination">{form.mode==="budget" ? "Destination (optional)" : ui("ui_destination")}</label>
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
            <label htmlFor="trip-days">{ui("ui_days")}</label>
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

          <div><label htmlFor="trip-start">{ui("ui_start_date")}</label><input id="trip-start" className="trip-input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
          <div><label htmlFor="trip-end">{ui("ui_end_date")}</label><input id="trip-end" className="trip-input" type="date" min={form.startDate || undefined} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>

          <div>
            <label htmlFor="trip-travellers">{ui("ui_travellers")}</label>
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
            <label htmlFor="trip-budget">{ui("ui_budget")}</label>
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
            <label htmlFor="trip-transport">{ui("ui_transport")}</label>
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
              <option value="none">No hotel needed</option>
            </select>
          </div>

          {form.hotelType!=="none" && +form.days!==1 && <label>{ui("ui_rooms")}<input type="number" min="1" max={form.travellers || 50} className="trip-input" value={form.rooms} onChange={e=>setForm({...form,rooms:e.target.value})}/></label>}
          <label>{ui("ui_interest")}<select className="trip-input" value={form.interest} onChange={e=>setForm({...form,interest:e.target.value})}>
            <option value="">Any interest</option>{["nature","temple","heritage","beach","food","adventure","family"].map(x=><option key={x}>{x}</option>)}
          </select></label>
          <div>
            <label htmlFor="round-trip">Return journey</label>
            <input id="round-trip" type="checkbox" checked={form.roundTrip} onChange={(e) => setForm({ ...form, roundTrip: e.target.checked })} />
          </div>

        </div>

        <details className="budget-options">
          <summary>Compare options and enter your own expenses</summary>
          <label>Also compare transport<select className="trip-input" value={form.compareTransport} onChange={e=>setForm({...form,compareTransport:e.target.value})}>
            <option value="">Selected mode only</option>{["train","bus","flight","car"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Also compare accommodation<select className="trip-input" value={form.compareHotel} onChange={e=>setForm({...form,compareHotel:e.target.value})}>
            <option value="">Selected stay only</option>{["budget","standard","luxury"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><input type="checkbox" checked={form.flexibleDates} onChange={e=>setForm({...form,flexibleDates:e.target.checked})}/> Check a day earlier and later</label>
          <label>Personal expense<input className="trip-input" value={manual.label} maxLength={80} onChange={e=>setManual({...manual,label:e.target.value})}/></label>
          <label>Personal amount (₹)<input className="trip-input" type="number" min="0" step="0.01" value={manual.amount} onChange={e=>setManual({...manual,amount:e.target.value})}/></label>
        </details>
        <button className="generate-btn" onClick={compare} disabled={loading}>{loading ? "Checking…" : comparison ? "Refresh comparisons" : form.mode==="budget" ? "Find destinations" : "Compare trip options"}</button>
        {form.destination.trim() && <button
          className="generate-btn"
          onClick={() => generateTrip()}
          disabled={loading}
        >
          {loading
            ? "Generating..."
            : ui("ui_plan_visits")}
        </button>}

      </div>

      {error && (
        <div className="planner-error" role="alert">
          {error}
        </div>
      )}

      {comparison && <div className="budget-card">
        <h2>Trip options</h2>
        <ReportIssue area="pricing"/>
        {!comparison.comparisons.length && <p role="status">We don’t have suggestions from this city yet. Add a destination to compare.</p>}
        {comparison.manual?.entries.map((entry,i)=><p key={i}>Your expense · {entry.label} · ₹{entry.total.toLocaleString("en-IN")} (excluded from quotes)</p>)}
        {comparison.comparisons.map(({request,pricing},index)=><article className="budget-choice" key={index}>
          <h3>{request.destination}</h3>
          <p>{request.days} days · {request.transport} · {request.hotelType==="none"?"No stay":request.hotelType+" stay"} · {request.startDate || "Dates open"}</p>
          <QuoteBreakdown pricing={pricing}/>
          <button onClick={()=>setForm({...form,...request,rooms:request.rooms || "",startDate:request.startDate || "",endDate:request.endDate || "",interest:request.interest || "",mode:"destination"})}>Choose {request.destination}</button>
        </article>)}
      </div>}
      {result?.pricing && <div className="budget-card"><h2>{ui("ui_travel_prices")}</h2>
        {result.warning && <p>{result.warning}</p>}
        <QuoteBreakdown pricing={result.pricing}/>
        <ReportIssue area="pricing"/>
      </div>}

      {result?.research && (
        <div className="budget-card research-summary" aria-live="polite">
          <h2>Research status</h2>
          <p>{result.research.status === "complete" ? "Source-backed research is available for this plan." : "Some details are unverified. Review the sources before travelling."}</p>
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
