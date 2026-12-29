const express = require("express");
const router = express.Router();

const {
  generateDayPlan
} = require("../controllers/dayPlannerController");
const requireAuth = require("../middleware/authMiddleware");
const { providerRateLimit } = require("../middleware/providerRateLimit");

router.post(
  "/generate",
  requireAuth,
  providerRateLimit("day-plan", 10),
  generateDayPlan
);

module.exports = router;
