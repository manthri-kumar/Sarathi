"use strict";

const axios = require("axios");
const { scheduleTrip, validateInput } = require("../services/itinerary/ScheduleService");
const { pricingForPlan } = require("../services/budget/BudgetIntelligenceService");

async function getDistanceMatrix(places, transportMode) {
  if (!process.env.GOOGLE_API_KEY || places.length < 2 || transportMode === "bike") return null;
  const rows = [];
  const mode = transportMode === "walking" ? "walking" : ["bus", "train"].includes(transportMode) ? "transit" : "driving";
  const destinations = places.map((p) => `${p.lat},${p.lng}`).join("|");
  const chunkSize = Math.max(1, Math.floor(100 / places.length));
  for (let start = 0; start < places.length; start += chunkSize) {
    const origins = places.slice(start, start + chunkSize).map((p) => `${p.lat},${p.lng}`).join("|");
    const { data } = await axios.get("https://maps.googleapis.com/maps/api/distancematrix/json", {
      params: { origins, destinations, mode, units: "metric", key: process.env.GOOGLE_API_KEY,
        ...(["bus", "train"].includes(transportMode) ? { transit_mode: transportMode === "train" ? "rail" : "bus" } : {}) },
      timeout: 10000,
    });
    if (data.status !== "OK" || !Array.isArray(data.rows) || data.rows.length !== Math.min(chunkSize, places.length - start)) {
      throw new Error("Distance Matrix unavailable");
    }
    rows.push(...data.rows.map((row) => row.elements));
  }
  return rows;
}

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
    if (process.env.GOOGLE_API_KEY && mode !== "bike") {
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

exports.optimizeRoute = async (req, res) => {
  let input;
  try { input = validateInput(req.body || {}); }
  catch (error) { return res.status(400).json({ error: error.message }); }

  const journeys = await journeyTimes(req.body);
  let matrix = null;
  let routingWarning = null;
  try { matrix = await getDistanceMatrix(input.places, input.transportMode); }
  catch (error) { routingWarning = "Route provider unavailable; travel legs use geographic estimates where possible."; }

  try {
    const timing = Object.fromEntries(journeys.filter(leg => leg.minutes).map(leg => [leg.key, leg.minutes]));
    const result = scheduleTrip({ ...req.body, ...timing }, matrix);
    result.journeys = journeys;
    if (journeys.some(leg => !leg.minutes)) {
      result.feasibility = "incomplete";
      result.feasibilityNote = "Local visits only. Add missing journey times before relying on arrival or return plans.";
    } else if (journeys.length) {
      result.assumptions.push("City-to-city durations are planning allowances. Verify exact departures and hotel transfers.");
    }
    if (routingWarning) result.assumptions.push(routingWarning);
    result.pricing = await pricingForPlan({
      origin: req.body.origin, destination: req.body.destination, startDate: input.startDate, endDate: req.body.endDate,
      days: input.days, travellers: input.travellers, transport: input.transportMode, budget: input.budget,
      rooms: req.body.rooms, hotelType: req.body.hotelType, roundTrip: req.body.roundTrip,
      placeIds: input.places.map(place => place.placeId).filter(Boolean),
    });
    return res.json(result);
  } catch (error) {
    if (error instanceof RangeError) return res.status(400).json({ error: error.message });
    console.error("[optimizeRoute]", error.name);
    return res.status(500).json({ error: "Could not build a validated itinerary" });
  }
};

module.exports.getDistanceMatrix = getDistanceMatrix;
