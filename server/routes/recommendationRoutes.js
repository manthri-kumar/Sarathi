const express = require("express");
const router = express.Router();

const {
  getRecommendations,
} = require("../controllers/recommendationController");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const protect = require("../middleware/authMiddleware");

// Each request fans out to 19 compliant 50 km provider queries. Limit both
// accounts and the whole service to bound the existing Maps billing exposure.
router.get("/", protect,
  providerRateLimit("recommendations", 3),
  providerRateLimit("recommendations-global", 10, { global: true, windowMs: 24 * 60 * 60 * 1000 }),
  getRecommendations);

module.exports = router;
