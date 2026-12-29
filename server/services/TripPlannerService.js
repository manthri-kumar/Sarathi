const axios = require("axios");
const Budget = require("./BudgetService");
const { selectPlaces } = require("./discoveryClassification");
const { scheduleTrip } = require("./itinerary/ScheduleService");
const { photoProxyUrl } = require("./placePhotoService");

const getBestTime = (name = "") => {
  name = name.toLowerCase();
  if (name.includes("beach")) return "Evening 🌇";
  if (name.includes("temple")) return "Morning 🌅";
  return "Morning / Evening 🌤️";
};

const formatPlace = (p) => ({
  placeId: p.place_id || null,
  name: p.name,
  lat: p.geometry.location.lat,
  lng: p.geometry.location.lng,
  rating: Number.isFinite(p.rating) ? p.rating : null,
  image: p.photos?.length
    ? photoProxyUrl(p.photos[0].photo_reference, 400)
    : null,
  bestTime: getBestTime(p.name),
  description: p.editorial_summary?.overview || null,
});

const buildSummary = (trip) => {
  const c = Budget.calcCosts(trip);
  return {
    type: "tripSummary",
    summary: {
      from: trip.source, to: trip.destination,
      travellers: trip.travellers, days: trip.days,
      transport: trip.transport,
      transportDetails: trip.transportDetails,
      hotelType: trip.hotelType,
      budget: trip.budget || null,
      distanceKm: trip.distanceKm, travelTime: trip.travelTime,
      costs: {
        transport: c.transportCost, hotel: c.hotelCost,
        food: c.foodCost, activities: c.activitiesCost, localTransport: c.localTransportCost,
        parking: c.parkingCost, contingency: c.contingencyCost, total: c.totalCost,
        perPerson: c.perPersonCost, perDay: c.perDayCost,
      },
      remaining: trip.budget ? trip.budget - c.totalCost : null,
      priceType: c.priceType,
      assumptions: c.assumptions,
      alternatives: c.alternatives,
    },
  };
};

const buildItinerary = async (trip) => {
  const c = Budget.calcCosts(trip);
  const { source, destination, days, budget, travellers, tripType } = trip;

  const typeHint = tripType && tripType !== "general" ? `${tripType} ` : "";
  let places = [];
  try {
    const r = await axios.get("https://maps.googleapis.com/maps/api/place/textsearch/json", {
      params: { query: `Top ${typeHint}tourist attractions in ${destination}`, key: process.env.GOOGLE_API_KEY },
    });
    places = selectPlaces(r.data.results, "", null, Math.min(12, days * 3))
      .map(({ place }) => place).filter((place) => place.geometry?.location).map(formatPlace);
  } catch { /* empty on failure */ }

  const selected = Array.isArray(trip.selectedPlaces) ? trip.selectedPlaces.filter((p) => p && p.name && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) : [];
  const seen = new Set(selected.map((p) => p.placeId).filter(Boolean));
  places = [...selected, ...places.filter((p) => !p.placeId || !seen.has(p.placeId))].slice(0, 12);

  if (budget && c.totalCost > budget) {
    return {
      type: "budgetExceeded",
      budgetData: {
        budget, totalCost: c.totalCost, shortBy: c.totalCost - budget,
        hotelCost: c.hotelCost, foodCost: c.foodCost, transportCost: c.transportCost, activitiesCost: c.activitiesCost,
        localTransportCost: c.localTransportCost, parkingCost: c.parkingCost, contingencyCost: c.contingencyCost,
        alternatives: c.alternatives,
        hotelRate: c.hotelRate, foodRate: c.foodRate,
        transportRate: c.transportPerPerson, days, travellers,
        roomsNeeded: c.roomsNeeded, hotelType: trip.hotelType, transport: trip.transport,
        distanceKm: trip.distanceKm,
      },
    };
  }

  const scheduled = places.length ? scheduleTrip({ places, days: Math.min(14, Number(days) || 1),
    travellers, transportMode: ["car", "bus", "train", "bike"].includes(trip.transport) ? trip.transport : "car",
    budget: budget || null, preferences: trip.preferences || {} }) : null;
  const itinerary = scheduled ? scheduled.schedule.map((day) => ({ day: day.day,
    schedule: day.slots.map((slot) => ({ time: `${slot.start}–${slot.end}`, place: slot.place,
      bestTime: slot.timingNote, visitDuration: slot.duration, travelMinutes: slot.travelMinutes,
      estimatedCost: places.length ? Math.floor(c.activitiesCost / places.length) : 0 })) })) : [];

  return {
    type: "itinerary",
    meta: { from: source, to: destination, travellers, days, tripType, transport: trip.transport },
    route: trip.distanceKm
      ? { distanceKm: trip.distanceKm, duration: trip.travelTime, from: source, to: destination }
      : null,
    transportDetails: trip.transportDetails,
    feasibility: scheduled?.feasibility || "unavailable",
    feasibilityNote: scheduled?.feasibilityNote || "No verified attractions were available to schedule.",
    unscheduled: scheduled?.unscheduled || [],
    budget: {
      total: budget || c.totalCost,
      hotel: c.hotelCost, food: c.foodCost, transport: c.transportCost, activities: c.activitiesCost,
      localTransport: c.localTransportCost, contingency: c.contingencyCost,
      parking: c.parkingCost, perDay: c.perDayCost,
      used: c.totalCost,
      remaining: budget ? budget - c.totalCost : 0,
      utilization: budget ? Math.round((c.totalCost / budget) * 100) : 100,
      perPerson: c.perPersonCost, range: c.range, priceType: c.priceType, assumptions: c.assumptions,
    },
    data: itinerary,
  };
};

module.exports = { formatPlace, getBestTime, buildSummary, buildItinerary };
