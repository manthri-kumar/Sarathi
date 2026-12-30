const axios = require("axios");
const { selectPlaces } = require("../services/discoveryClassification");
const { estimateTripBudget } = require("../services/budget/BudgetCalculationService");
const { scheduleTrip } = require("../services/itinerary/ScheduleService");
const { photoProxyUrl } = require("../services/placePhotoService");
const { getRoute } = require("../services/TransportService");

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
    if (!["bus", "train", "car", "bike", "flight"].includes(transport) || !["budget", "standard", "luxury"].includes(hotelType)) {
      return res.status(400).json({ success: false, message: "Choose a supported transport and hotel type" });
    }
    if (!process.env.GOOGLE_API_KEY) return res.status(503).json({ success: false, message: "Places provider is unavailable" });

    /* ================= PLACES ================= */

    const placesRes = await axios.get(
      "https://maps.googleapis.com/maps/api/place/textsearch/json",
      {
        params: { query: `Top tourist attractions in ${destination.trim()}`, key: process.env.GOOGLE_API_KEY },
        timeout: 10000
      }
    );

    if (!["OK", "ZERO_RESULTS"].includes(placesRes.data.status)) {
      return res.status(502).json({ success: false, message: "Places provider is temporarily unavailable" });
    }

    const places = selectPlaces(placesRes.data.results, "", null, Math.min(12, totalDays * 3))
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

    const route = origin?.trim() ? await getRoute(origin.trim(), destination.trim()) : null;
    const estimate = estimateTripBudget({ days: totalDays, travellers: totalTravellers, budget: totalBudget,
      transport, hotelType, roundTrip: req.body.roundTrip !== false, distanceKm: route?.km });

    /* ================= ITINERARY ================= */

    const travelMinutes = Number.isFinite(route?.durationMinutes) ? route.durationMinutes : 0;
    const scheduled = places.length ? scheduleTrip({ places, days: totalDays,
      startDate, endDate, travellers: totalTravellers, transportMode: ["car", "bike"].includes(transport) ? transport : "car", budget: totalBudget,
      outboundMinutes: travelMinutes, returnMinutes: req.body.roundTrip !== false ? travelMinutes : 0 }) : null;

    res.json({
      success: true,

      budget: {
        total: totalBudget,
        hotel: estimate.hotelCost,
        food: estimate.foodCost,
        transport: estimate.transportCost,
        parking: estimate.parkingCost,
        activities: estimate.activitiesCost,
        localTransport: estimate.localTransportCost,
        contingency: estimate.contingencyCost,
        used: estimate.totalCost,
        perPerson: estimate.perPersonCost,
        perDay: estimate.perDayCost,
        oneWayFare: estimate.oneWayFare,
        route: route ? { distanceKm: route.km, duration: route.durationText, estimated: Boolean(route.estimated) } : null,
        range: estimate.range,
        remaining: estimate.remaining,
        status: estimate.budgetStatus,
        alternatives: estimate.alternatives,
        currency: estimate.currency,
        priceType: estimate.priceType,
        assumptions: estimate.assumptions,
        calculatedAt: estimate.calculatedAt
      },

      itinerary: scheduled?.schedule || [],
      unscheduled: scheduled?.unscheduled || [],
      feasibility: scheduled?.feasibility || "unavailable",
      feasibilityNote: scheduled?.feasibilityNote || "No verified attractions were available to schedule."
    });

  } catch (err) {
    console.log(err);

    res.status(500).json({
      success: false,
      message: "Failed to generate trip"
    });
  }
};
