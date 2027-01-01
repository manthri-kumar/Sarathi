"use strict";

const { searchTravelPrices, summarizePricing } = require("./pricing/TravelPricingService");
const { CLASS_CODES } = require("./TrainService");
const { tripDates } = require("./TripInputService");

// Keep legacy session fares and previously saved quotes out of new searches.
function transportPreferences(trip) {
  const { type, option, klass, trainNumber } = trip.transportDetails || {};
  return { type, option, klass, trainNumber };
}

async function pricingForTrip(trip, search = searchTravelPrices) {
  const { source, destination, startDate, endDate, travellers, transport, budget, hotelType, roundTrip } = trip;
  if (!source || !destination || !startDate || !endDate || !travellers || !transport ||
      tripDates(startDate, trip.days)?.endDate !== endDate) {
    return summarizePricing({ budget });
  }
  const { option, klass, trainNumber } = transportPreferences(trip);
  return search({
    origin: source, destination, startDate, endDate, travellers, transport, budget, hotelType,
    ...(trip.rooms && { rooms:trip.rooms }),
    ...(trip.selectedPlaces?.length && {placeIds:trip.selectedPlaces.map(p=>p.placeId).filter(Boolean)}),
    roundTrip: roundTrip !== false,
    transportClass: transport === "train" ? CLASS_CODES[klass] : option,
    ...(transport === "train" && trainNumber && { trainNumber }),
  });
}

module.exports = { transportPreferences, pricingForTrip };
