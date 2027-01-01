"use strict";

const express = require("express");
const requireAuth = require("../middleware/authMiddleware");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const { searchTravelPrices } = require("../services/pricing/TravelPricingService");
const { pricingRequest } = require("../services/pricing/PricingRequest");
const { compareBudgetPlans } = require("../services/budget/BudgetIntelligenceService");
const { chatRequestContext } = require("../services/ChatRequestContext");

const router = express.Router();

router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
router.post("/search", requireAuth, providerRateLimit("pricing-search", 5), chatRequestContext, async (req, res) => {
  const request = pricingRequest(req.body);
  if (!request) return res.status(400).json({ error: "Enter valid cities, future dates, travellers, rooms and transport." });
  try {
    return res.json(await searchTravelPrices(request));
  } catch {
    if (res.destroyed) return;
    return res.status(503).json({ error: "Travel pricing is temporarily unavailable." });
  }
});

router.post("/compare", requireAuth, providerRateLimit("pricing-compare", 3), chatRequestContext, async (req, res) => {
  try {
    return res.json(await compareBudgetPlans(req.body || {}));
  } catch (error) {
    if (res.destroyed) return;
    if (error instanceof RangeError) return res.status(400).json({ error: error.message });
    return res.status(503).json({ error: "Comparison is temporarily unavailable." });
  }
});

module.exports = router;
