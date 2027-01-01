const axios = require("axios");
const { transportPreferences, pricingForTrip } = require("./BudgetService");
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

const buildSummaryWithPricing = async (trip) => ({
  type: "tripSummary",
  summary: {
    from: trip.source, to: trip.destination,
    travellers: trip.travellers, days: trip.days,
    startDate: trip.startDate, endDate: trip.endDate,
    roundTrip: trip.roundTrip !== false,
    transport: trip.transport,
    transportDetails: transportPreferences(trip),
    hotelType: trip.hotelType,
    budget: trip.budget ?? null,
    distanceKm: trip.distanceKm, travelTime: trip.travelTime,
    pricing: await pricingForTrip(trip),
  },
});

const buildItinerary = async (trip) => {
  const { source, destination, days, budget, travellers, tripType } = trip;

  const typeHint = tripType && tripType !== "general" ? `${tripType} ` : "";
  let places = [];
  try {
    if (!process.env.GOOGLE_API_KEY) throw new Error("Places unavailable");
    const r = await axios.get("https://maps.googleapis.com/maps/api/place/textsearch/json", {
      timeout: 8000,
      params: { query: `Top ${typeHint}tourist attractions in ${destination}`, key: process.env.GOOGLE_API_KEY },
    });
    places = selectPlaces(r.data.results, "", null, Math.min(12, days * 3))
      .map(({ place }) => place).filter((place) => place.geometry?.location).map(formatPlace);
  } catch { /* empty on failure */ }

  const selected = Array.isArray(trip.selectedPlaces) ? trip.selectedPlaces.filter((p) => p && p.name && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) : [];
  const seen = new Set(selected.map((p) => p.placeId).filter(Boolean));
  places = [...selected, ...places.filter((p) => !p.placeId || !seen.has(p.placeId))].slice(0, 12);

  const scheduled = places.length ? scheduleTrip({ places, days: Math.min(14, Number(days) || 1),
    startDate: trip.startDate, endDate: trip.endDate, travellers, transportMode: ["car", "bus", "train", "bike"].includes(trip.transport) ? trip.transport : "car",
    budget: budget || null, preferences: trip.preferences || {} }) : null;
  const itinerary = scheduled ? scheduled.schedule.map((day) => ({ day: day.day, date: day.date,
    schedule: day.slots.map((slot) => ({ time: `${slot.start}–${slot.end}`, place: slot.place,
      bestTime: slot.timingNote, visitDuration: slot.duration, travelMinutes: slot.travelMinutes })) })) : [];

  return {
    type: "itinerary",
    meta: { from: source, to: destination, travellers, days, tripType, transport: trip.transport },
    route: trip.distanceKm
      ? { distanceKm: trip.distanceKm, duration: trip.travelTime, from: source, to: destination }
      : null,
    transportDetails: transportPreferences(trip),
    feasibility: scheduled?.feasibility || "unavailable",
    feasibilityNote: scheduled?.feasibilityNote || "No verified attractions were available to schedule.",
    unscheduled: scheduled?.unscheduled || [],
    pricing: await pricingForTrip(trip),
    schedule: scheduled?.schedule || [],
    data: itinerary,
  };
};

module.exports = { formatPlace, getBestTime, buildSummaryWithPricing, buildItinerary };
