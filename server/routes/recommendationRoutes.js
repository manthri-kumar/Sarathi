const express = require("express");
const router = express.Router();

const {
  getRecommendations,
} = require("../controllers/recommendationController");
const { providerRateLimit } = require("../middleware/providerRateLimit");

router.get("/", providerRateLimit("recommendations", 30), getRecommendations);

module.exports = router;
