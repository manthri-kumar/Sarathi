import { useState } from "react";
import "./DayPlanner.css";
import QuoteBreakdown from "../components/ChatPanel/QuoteBreakdown";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import { API_URL } from "../config";

export default function DayPlanner() {

  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");

  const [interest, setInterest] =
    useState("nature");

  const [result, setResult] =
    useState(null);

  const [details,setDetails] = useState({city:"",date:"",transport:"walking",travellers:1});
  const change = e => { setResult(null); setDetails({...details,[e.target.name]:e.target.value}); };
  const generatePlan = () => {

    setError("");
    setLoading(true);

    if (!navigator.geolocation) { setLoading(false); setError("Location is unavailable. Try Trip Planner with a city."); return; }
    navigator.geolocation.getCurrentPosition(

      async (position) => {

        try {

          const lat =
            position.coords.latitude;

          const lng =
            position.coords.longitude;

          const res = await fetch(
  `${API_URL}/api/day-planner/generate`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("token") || ""}`
    },
    body: JSON.stringify({
      lat,
      lng,
      ...details, interest
    })
  }
);
          if (!res.ok) {
            throw new Error((await res.json()).message || "Day planning is temporarily unavailable.");
          }
          const data =
            await res.json();

          setResult(data);

          setLoading(false);

        } catch (err) {

          console.error("Day planner request failed");

          setError(err.message);

          setLoading(false);

        }

      },

      () => {
        setError("Location access is required to create a nearby day plan.");
        setLoading(false);
      }

    );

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

        <div className="day-page">

          <div className="day-header">

            <h1>
              Plan Your Day
            </h1>

            <p>
              Generate a smart itinerary
              around your current location
            </p>

          </div>

          <div className="day-form-card">

            <label>Current city for price checks<input className="day-input" name="city" value={details.city} onChange={change} /></label>
            <label>Visit date<input className="day-input" name="date" type="date" value={details.date} onChange={change}/></label>
            <label>Travellers<input className="day-input" name="travellers" type="number" min="1" max="50" value={details.travellers} onChange={change}/></label>
            <label>Local travel<select className="day-input" name="transport" value={details.transport} onChange={change}>
              <option value="walking">Walk</option><option value="car">Car</option><option value="bus">Bus</option>
            </select></label>
            <label htmlFor="day-interest">
              What are you interested in?
            </label>

            <select
              className="day-input"
              id="day-interest" value={interest}
              onChange={(e) =>
                setInterest(
                  e.target.value
                )
              }
            >
              <option value="nature">
                Nature
              </option>

              <option value="temple">
                Temple
              </option>

              <option value="food">
                Food
              </option>

              <option value="history">
                History
              </option>

              <option value="shopping">
                Shopping
              </option>

              <option value="adventure">
                Adventure
              </option>
            </select>

            <button
              className="generate-btn"
              onClick={generatePlan}
              disabled={loading}
            >
              {
                loading
                  ? "Generating..."
                  : "Generate My Day"
              }
            </button>

          </div>

          {error && (
            <div className="planner-error" role="alert">
              {error}
            </div>
          )}

          {result?.stats && (

            <div className="stats-card">

              <h2>
                📊 Day Summary
              </h2>

              <div className="stats-row">
                <span>
                  Places Covered
                </span>

                <span>
                  {
                    result.stats
                      .placesCovered
                  }
                </span>
              </div>

              <QuoteBreakdown pricing={result.pricing} />
              <p>Suggested order only. Confirm opening hours and travel times before leaving.</p>

            </div>

          )}

          {result?.schedule && (

            <div className="schedule-card">

              <h2>
                📅 Today's Plan
              </h2>

              <div className="schedule-grid">

                {[
                  {
                    label:
                      "🌅 Morning",
                    data:
                      result.schedule
                        .morning
                  },
                  {
                    label:
                      "☀️ Afternoon",
                    data:
                      result.schedule
                        .afternoon
                  },
                  {
                    label:
                      "🌇 Evening",
                    data:
                      result.schedule
                        .evening
                  },
                  {
                    label:
                      "🌙 Night",
                    data:
                      result.schedule
                        .night
                  }
                ]
                .filter((item) => item.data && typeof item.data === "object")
                .map(
                  (
                    item,
                    index
                  ) => (

                    <div
                      key={index}
                      className="schedule-place"
                    >

                      <img
  src={item.data.image}
  alt={item.data.name}
  onError={(e) => {
    e.target.src =
      `https://picsum.photos/800/600?random=${index}`;
  }}
/>

                      <div className="schedule-content">

  <span className="time-badge">
    {item.label}
  </span>

  <h3>
    {item.data.name}
  </h3>

  <p>
    ⭐ {item.data.rating}
  </p>

  <button
    className="navigate-btn"
    onClick={() =>
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${item.data.lat},${item.data.lng}`,
        "_blank"
      )
    }
  >
     Navigate
  </button>

</div>

                    </div>

                  )
                )}

              </div>

            </div>

          )}

        </div>

      </div>

    </>
  );
}
