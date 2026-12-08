const express = require("express");
const router = express.Router();
const {
  generateTrip
} = require("../controllers/tripPlannerController");
const requireAuth = require("../middleware/authMiddleware");
const { researchTrip, planBudget } = require("../controllers/researchController");

router.post("/generate", generateTrip);
router.post("/research", requireAuth, researchTrip);
router.post("/plan", requireAuth, planBudget);

module.exports = router;
