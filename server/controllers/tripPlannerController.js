const axios = require("axios");
const { selectPlaces } = require("../services/discoveryClassification");
const { scheduleTrip } = require("../services/itinerary/ScheduleService");
const { photoProxyUrl } = require("../services/placePhotoService");
const { getRoute } = require("../services/TransportService");
const { pricingRequest } = require("../services/pricing/PricingRequest");
const { pricingForPlan } = require("../services/budget/BudgetIntelligenceService");

exports.generateTrip = async (req, res) => {
  try {
    const {
      destination,
      origin,
      days,
      travellers,
      budget,
      transport,
      hotelType,
      startDate,
      endDate,
    } = req.body;

    const request = pricingRequest(req.body, { draft: true });
    if (!request || request.budget == null) {
      return res.status(400).json({ success: false, message: "Check dates, room occupancy, traveller count, cities and budget." });
    }
    if (typeof destination !== "string" || destination.trim().length < 2 || destination.length > 120) {
      return res.status(400).json({ success: false, message: "A valid destination is required" });
    }
    if (origin != null && (typeof origin !== "string" || origin.length > 120)) {
      return res.status(400).json({ success: false, message: "A valid origin is required" });
    }

    const totalDays = Number(days);
    const totalTravellers = Number(travellers);
    const totalBudget = Number(budget);
    if (!Number.isInteger(totalDays) || totalDays < 1 || totalDays > 14 || !Number.isInteger(totalTravellers) || totalTravellers < 1 || totalTravellers > 50 || !Number.isFinite(totalBudget) || totalBudget < 0) {
      return res.status(400).json({ success: false, message: "Invalid trip parameters" });
    }
    if (startDate || endDate) {
      const start = Date.parse(`${startDate}T00:00:00Z`);
      const end = Date.parse(`${endDate}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || "") || !/^\d{4}-\d{2}-\d{2}$/.test(endDate || "") ||
        !Number.isFinite(start) || !Number.isFinite(end) || Math.round((end - start) / 86400000) + 1 !== totalDays) {
        return res.status(400).json({ success: false, message: "Dates must match the selected number of days" });
      }
    }
    if (!["bus", "train", "car", "bike", "flight"].includes(transport) || !["budget", "standard", "luxury", "none"].includes(hotelType)) {
      return res.status(400).json({ success: false, message: "Choose a supported transport and hotel type" });
    }

    /* ================= PLACES ================= */

    const placesRes = process.env.GOOGLE_API_KEY ? await axios.get(
      "https://maps.googleapis.com/maps/api/place/textsearch/json",
      {
        params: { query: `Top tourist attractions in ${destination.trim()}`, key: process.env.GOOGLE_API_KEY },
        timeout: 10000
      }
    ).catch(() => null) : null;

    const placesAvailable = ["OK", "ZERO_RESULTS"].includes(placesRes?.data?.status);
    const results = placesAvailable && Array.isArray(placesRes.data.results) ? placesRes.data.results : [];
    const matches = request.placeIds?.length ? results.filter(place => request.placeIds.includes(place.place_id)) : results;
    const places = selectPlaces(matches, request.interest || "", null, Math.min(12, totalDays * 3))
      .map(({ place }) => place).filter((place) => place.geometry?.location)
      .map((p) => ({
        name: p.name,
        placeId: p.place_id || null,
        rating: Number.isFinite(p.rating) ? p.rating : null,
        address: p.formatted_address || "",

        image: p.photos?.length
          ? photoProxyUrl(p.photos[0].photo_reference, 800)
          : null,

        lat: p.geometry?.location?.lat ?? null,
        lng: p.geometry?.location?.lng ?? null,
        openingPeriods: p.opening_hours?.periods || null
      }));

    const route = origin?.trim() && ["car", "bike"].includes(transport) ? await getRoute(origin.trim(), destination.trim()) : null;

    /* ================= ITINERARY ================= */

    const travelMinutes = Number.isFinite(route?.durationMinutes) ? route.durationMinutes : 0;
    const scheduled = places.length ? scheduleTrip({ places, days: totalDays,
      startDate, endDate, travellers: totalTravellers, transportMode: ["car", "bike"].includes(transport) ? transport : "car", budget: totalBudget,
      outboundMinutes: travelMinutes, returnMinutes: req.body.roundTrip !== false ? travelMinutes : 0 }) : null;

    const pricing = await pricingForPlan({ ...request, placeIds: request.placeIds || places.map(place => place.placeId) });

    res.json({
      success: true,
      pricing,
      warning: !placesAvailable ? "Attraction search is unavailable. You can still review prices and your own expenses."
        : !places.length ? "No matching attractions were verified. Try another location or interest."
        : !route ? "Intercity travel times are unavailable and excluded from this local visit schedule." : null,

      budget: {
        total: totalBudget,
        route: route ? { distanceKm: route.km, duration: route.durationText, estimated: Boolean(route.estimated) } : null,
        used: pricing.completeTotal,
        remaining: pricing.completeTotal == null ? null : pricing.remainingAfterQuoted,
        status: pricing.budgetStatus,
        currency: "INR",
        priceType: pricing.completeTotal == null ? "unavailable" : "provider_quotes",
        calculatedAt: new Date().toISOString()
      },

      itinerary: scheduled?.schedule || [],
      unscheduled: scheduled?.unscheduled || [],
      feasibility: scheduled?.feasibility || "unavailable",
      feasibilityNote: scheduled?.feasibilityNote || "No verified attractions were available to schedule."
    });

  } catch (err) {
    console.error("[trip-planner] failed", err.name);

    res.status(500).json({
      success: false,
      message: "Failed to generate trip"
    });
  }
};
