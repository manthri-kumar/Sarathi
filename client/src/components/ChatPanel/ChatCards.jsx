import React from "react";
import MessageFormatter from "./MessageFormatter";
import QuoteBreakdown from "./QuoteBreakdown";

function hidePhoto(event) {
  const image = event.currentTarget;
  const container = image.closest(".chat-card-media") || image;
  container.hidden = true;
}

function navigateTo(place) {
  const params = new URLSearchParams({ api: "1", destination: place.lat + "," + place.lng });
  if (place.placeId) params.set("destination_place_id", place.placeId);
  window.open("https://www.google.com/maps/dir/?" + params, "_blank", "noopener,noreferrer");
}

export default function ChatCards({ msg, sendMessage, latest }) {
  return <>
    {msg.type === "savedTrips" && (
      <div className="chat-bubble-wrap">
        <div className="chat-bubble">
          <p>{msg.text || "Your saved trips"}</p>
          {msg.trips?.map((trip) => (
            <p key={trip.id}>{trip.name}{trip.travellers ? " · " + trip.travellers + " traveller(s)" : ""}</p>
          ))}
          <a href="/my-trips">Open My Trips</a>
        </div>
      </div>
    )}

    {msg.type === "places" && (
      <div className="chat-bubble-wrap">
        <div className="chat-cards">
          {msg.data?.map((p, idx) => {

            const isTemple = msg.placeType === "temple";
            return (
              <div key={p.placeId || idx} className="chat-card">
                {p.image && <div className="chat-card-media">
                  <img src={p.image} alt="" loading="lazy" onError={hidePhoto} />
                </div>}
                <div className="card-content">
                  <h4>{p.name}</h4>
                  <p className="card-meta">
                    {p.rating && <span className="card-rating">⭐ {p.rating}</span>}
                    {p.reviewsCount != null && <span className="card-dot">·</span>}
                    {p.reviewsCount != null && <span>{p.reviewsCount} reviews</span>}
                    {p.distanceKm != null && <span className="card-dot">·</span>}
                    {p.distanceKm != null && <span>{p.distanceKm} km</span>}
                  </p>
                  {p.bestTime && <p className="subtitle">{p.bestTime}</p>}

                  <div className="card-actions">
                    <button onClick={() => navigateTo(p)}>Navigate</button>
                    {isTemple && (
                      <button
                        className="card-secondary"
                        onClick={() => sendMessage(`Tell me the story of ${p.name}`)}
                      >
                        Temple Story
                      </button>
                    )}

                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {msg.reprompt && (
          <div className="chat-bubble" style={{ marginTop: 6 }}>
            <MessageFormatter text={msg.reprompt} />
          </div>
        )}
      </div>
    )}

    {/* ── TRIP SUMMARY ── */}
    {msg.type === "tripSummary" && (
      <div className="trip-summary-card">
        <div className="summary-head">
          <span>📋 Trip Summary</span>
          <strong>{msg.summary.transport}</strong>
        </div>

        <div className="summary-grid">
          {[
            ["From", msg.summary?.from],
            ["To", msg.summary?.to],
            ["Travelers", msg.summary?.travellers],
            ["Days", msg.summary?.days],
            ["Hotel", msg.summary?.hotelType],
            ...(msg.summary.startDate ? [["From date", msg.summary.startDate], ["Until", msg.summary.endDate]] : []),
            ...(msg.summary.budget ? [["Your budget", "₹" + msg.summary.budget.toLocaleString("en-IN")]] : []),
            ...(msg.summary?.distanceKm ? [["Distance", `${msg.summary.distanceKm} km`]] : []),
            ...(msg.summary?.travelTime ? [["Travel time", msg.summary.travelTime]] : []),
          ].map(([k, v]) => (
            <div key={k} className="summary-row">
              <span>{k}</span>
              <span>{v}</span>
            </div>
          ))}
        </div>

        <QuoteBreakdown pricing={msg.pricing} />
        {latest && <><button className="summary-confirm" onClick={() => sendMessage("confirm trip")}>
          ✅ Confirm &amp; Generate Itinerary
        </button>

        <div className="summary-edits">
          <button onClick={() => sendMessage("edit budget")}>Budget</button>
          <button onClick={() => sendMessage("edit dates")}>Dates</button>
          <button onClick={() => sendMessage("edit days")}>Days</button>
          <button onClick={() => sendMessage("edit travellers")}>Travelers</button>
          <button onClick={() => sendMessage("edit transport")}>Transport</button>
          <button onClick={() => sendMessage("edit hotel")}>Hotel</button>
          <button onClick={() => sendMessage("edit destination")}>Destination</button>
        </div></>}
      </div>
    )}

    {msg.type === "itinerary" && (
      <div className="itinerary-box">
        {msg.route && (
          <div className="budget-card">
            <div className="budget-row">
              <span>
                📍 {msg.route.from} → {msg.route.to}
              </span>
            </div>
            <div className="budget-row">
              <span>Distance</span>
              <span>{msg.route.distanceKm} km</span>
            </div>
            <div className="budget-row">
              <span>Travel time</span>
              <span>{msg.route.duration}</span>
            </div>
          </div>
        )}

        <QuoteBreakdown pricing={msg.pricing} />
        <p>{msg.feasibilityNote}</p>
        {msg.unscheduled?.length > 0 && <p role="alert">Unscheduled: {msg.unscheduled.join(", ")}</p>}
        {msg.data?.map((day, idx) => (
          <div key={idx} className="day-card">
            <h3>Day {day.day}{day.date && " · " + day.date}</h3>
            {day.schedule?.map((item, jdx) => (
              <div key={jdx} className="mini-card">
                {item.place?.image && <img src={item.place.image} alt="" onError={hidePhoto} />}
                <div>
                  <p>{item.place?.name || "Unnamed place"}</p>
                  <small>
                    {item.time || item.bestTime}
                    {item.visitDuration ? ` · ${item.visitDuration}` : ""}
                  </small>
                  {item.place && (
                    <button className="mini-card-navigate" onClick={() => navigateTo(item.place)}>
                      Navigate
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}
        {latest && msg.data.some(day => day.schedule.length > 0) && <button className="summary-confirm" onClick={() => sendMessage("Save this itinerary")}>Save this itinerary</button>}
      </div>
    )}

  </>;
}
