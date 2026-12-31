"use strict";

const express = require("express");
const requireAuth = require("../middleware/authMiddleware");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const { searchTravelPrices } = require("../services/pricing/TravelPricingService");

const router = express.Router();

router.post("/search", requireAuth, providerRateLimit("pricing-search", 5), async (req, res) => {
  const { origin, destination, startDate, endDate, travellers, transport, budget, transportClass, trainNumber, roundTrip, hotelType } = req.body || {};
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof origin !== "string" || origin.trim().length < 2 || origin.length > 120 ||
    typeof destination !== "string" || destination.trim().length < 2 || destination.length > 120 ||
    !date.test(startDate || "") || !date.test(endDate || "") || startDate > endDate ||
    !Number.isInteger(Number(travellers)) || Number(travellers) < 1 || Number(travellers) > 50 ||
    !["train", "bus", "flight", "car", "bike"].includes(transport) ||
    (budget != null && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) ||
    (transportClass != null && (typeof transportClass !== "string" || transportClass.length > 24)) ||
    (trainNumber != null && !/^\d{4,6}$/.test(String(trainNumber))) ||
    (roundTrip != null && typeof roundTrip !== "boolean") ||
    (hotelType != null && !["none", "budget", "standard", "luxury"].includes(hotelType))) {
    return res.status(400).json({ error: "Enter valid cities, dates, travellers and transport to search prices." });
  }

  try {
    const result = await searchTravelPrices({ origin: origin.trim(), destination: destination.trim(),
      startDate, endDate, travellers: Number(travellers), transport, budget, transportClass, trainNumber, roundTrip, hotelType });
    return res.json(result);
  } catch (error) {
    console.error("[pricing/search]", error.message);
    return res.status(503).json({ error: "Travel pricing is temporarily unavailable." });
  }
});

module.exports = router;
