const express = require("express");
const router = express.Router();
const {
  generateTrip
} = require("../controllers/tripPlannerController");
const requireAuth = require("../middleware/authMiddleware");
const { researchTrip, planBudget } = require("../controllers/researchController");
const { providerRateLimit } = require("../middleware/providerRateLimit");

router.post("/generate", requireAuth, providerRateLimit("trip-generate", 10), generateTrip);
router.post("/research", requireAuth, providerRateLimit("trip-research", 10), researchTrip);
router.post("/plan", requireAuth, planBudget);

module.exports = router;
