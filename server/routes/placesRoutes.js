"use strict";

const express = require("express");
const router = express.Router();

const controller = require("../controllers/placesController");
const { getPlacePhoto } = require("../services/placePhotoService");
const { providerRateLimit } = require("../middleware/providerRateLimit");

router.get("/photo", providerRateLimit("place-photo", 120), getPlacePhoto);

// Explore page
router.get("/", providerRateLimit("places-nearby", 60), controller.getNearbyPlaces);

// Search page
router.get("/search", providerRateLimit("places-search", 30), controller.searchPlaces);

// Place Details
router.get("/details/:placeId", providerRateLimit("places-details", 60), controller.getPlaceDetails);

module.exports = router;
