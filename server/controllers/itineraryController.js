"use strict";

const axios = require("axios");
const { scheduleTrip, validateInput } = require("../services/itinerary/ScheduleService");
const { searchTravelPrices, summarizePricing } = require("../services/pricing/TravelPricingService");

async function getDistanceMatrix(places, transportMode) {
  if (!process.env.GOOGLE_API_KEY || places.length < 2) return null;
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

exports.optimizeRoute = async (req, res) => {
  let input;
  try { input = validateInput(req.body || {}); }
  catch (error) { return res.status(400).json({ error: error.message }); }

  let matrix = null;
  let routingWarning = null;
  try { matrix = await getDistanceMatrix(input.places, input.transportMode); }
  catch (error) { routingWarning = "Route provider unavailable; travel legs use geographic estimates where possible."; }

  try {
    const result = scheduleTrip(req.body, matrix);
    if (routingWarning) result.assumptions.push(routingWarning);
    result.pricing = req.body.origin && req.body.destination && req.body.startDate && req.body.endDate && req.body.transportMode
      ? await searchTravelPrices({ origin: req.body.origin, destination: req.body.destination,
        startDate: req.body.startDate, endDate: req.body.endDate, travellers: req.body.travellers,
        transport: req.body.transportMode, budget: req.body.budget })
      : summarizePricing({ budget: req.body.budget });
    return res.json(result);
  } catch (error) {
    console.error("[optimizeRoute]", error.message);
    return res.status(500).json({ error: "Could not build a validated itinerary" });
  }
};

module.exports.getDistanceMatrix = getDistanceMatrix;
