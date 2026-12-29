"use strict";

const express = require("express");
const { getFoodForCity } = require("../controllers/foodController");

const router = express.Router();
const { providerRateLimit } = require("../middleware/providerRateLimit");

router.get("/", providerRateLimit("food", 30), getFoodForCity);

module.exports = router;
