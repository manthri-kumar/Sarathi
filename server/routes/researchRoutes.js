"use strict";

const express = require("express");
const requireAuth = require("../middleware/authMiddleware");
const { doResearch } = require("../controllers/researchController");

const router = express.Router();
router.post("/", requireAuth, doResearch);
module.exports = router;
