const express = require("express");
const router = express.Router();

const {
  getRecommendations,
} = require("../controllers/recommendationController");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const protect = require("../middleware/authMiddleware");

router.get("/", protect,
  providerRateLimit("recommendation-http", 60),
  getRecommendations);

module.exports = router;
