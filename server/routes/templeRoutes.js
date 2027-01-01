"use strict";

const express  = require("express");
const router   = express.Router();
const requireAuth = require("../middleware/authMiddleware");
const { researchTemple } = require("../controllers/researchController");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const { chatRequestContext } = require("../services/ChatRequestContext");

const {
  getNearbyTemples,
  searchTemples,
  getTempleDetails,
  getEnrichedTemple,
  getTempleVideos,
  getNearbyServicePlaces,
  templeChat,
} = require("../controllers/templeController");

router.get("/nearby", providerRateLimit("temple-nearby", 40), getNearbyTemples);
router.get("/search", providerRateLimit("temple-search", 30), searchTemples);
router.get("/details/:placeId", providerRateLimit("temple-details", 50), getTempleDetails);
router.get("/enriched", providerRateLimit("temple-enriched", 20), chatRequestContext, getEnrichedTemple);
router.get("/videos", providerRateLimit("temple-videos", 20), getTempleVideos);
router.get("/nearby-services", providerRateLimit("temple-services", 30), getNearbyServicePlaces);
router.post("/research", requireAuth, providerRateLimit("temple-research", 10), researchTemple);

router.post("/chat", requireAuth, providerRateLimit("temple-chat", 20), chatRequestContext, templeChat);

module.exports = router;
