"use strict";

const express = require("express");
const router = express.Router();

const { optimizeRoute } = require("../controllers/itineraryController");
const requireAuth = require("../middleware/authMiddleware");
const { providerRateLimit } = require("../middleware/providerRateLimit");

// POST /api/itinerary/optimize
router.post("/optimize", requireAuth, providerRateLimit("itinerary", 10), optimizeRoute);

module.exports = router;
