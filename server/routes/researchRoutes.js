"use strict";

const express = require("express");
const requireAuth = require("../middleware/authMiddleware");
const { doResearch } = require("../controllers/researchController");

const { providerRateLimit } = require("../middleware/providerRateLimit");
const { chatRequestContext } = require("../services/ChatRequestContext");
const router = express.Router();
router.post("/", requireAuth, providerRateLimit("research",10), chatRequestContext, doResearch);
module.exports = router;
