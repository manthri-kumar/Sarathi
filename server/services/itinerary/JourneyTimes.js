"use strict";

const axios = require("axios");

// Read both directions independently. City-to-city routing is an approximation
// for the chosen dates, never a confirmed departure, ticket or booking.
async function journeyTimes(body) {
  const from = body.origin?.trim();
  const to = body.destination?.trim();
  if (!from || !to || from.toLowerCase() === to.toLowerCase()) return [];
  const legs = [{ key: "outboundMinutes", from, to }];
  if (body.roundTrip !== false) legs.push({ key: "returnMinutes", from: to, to: from });
  return Promise.all(legs.map(async leg => {
    const allowance = Number(body[leg.key]);
    if (allowance > 0) return { ...leg, minutes: allowance, source: "traveller" };
    const mode = body.transportMode || "car";
    if (process.env.GOOGLE_API_KEY && !["bike", "flight"].includes(mode)) {
      try {
        const transit = ["train", "bus"].includes(mode);
        const { data } = await axios.get("https://maps.googleapis.com/maps/api/distancematrix/json", {
          params: { origins: leg.from, destinations: leg.to, key: process.env.GOOGLE_API_KEY,
            mode: transit ? "transit" : mode === "walking" ? "walking" : "driving",
            ...(transit && { transit_mode: mode === "train" ? "rail" : "bus" }) },
          timeout: 8000,
        });
        const edge = data.status === "OK" && data.rows?.[0]?.elements?.[0];
        if (edge?.status === "OK" && Number.isFinite(edge.duration?.value) && edge.duration.value > 0 &&
          Number.isFinite(edge.distance?.value) && edge.distance.value > 0) {
          return { ...leg, minutes: Math.ceil(edge.duration.value / 60),
            km: Math.round(edge.distance.value / 100) / 10, source: "google_distance_matrix" };
        }
      } catch { /* Unsupported journeys remain visible as unresolved. */ }
    }
    return { ...leg, minutes: null, source: "unavailable" };
  }));
}

module.exports = { journeyTimes };
