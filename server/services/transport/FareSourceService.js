"use strict";

const { searchTravelPrices } = require("../pricing/TravelPricingService");

// Compatibility entry points. Only a matching offer for the entire party can
// supply a payable amount. Missing details do not trigger alternative searches.
async function fareFor(transport, input = {}) {
  const origin = input.origin || input.source || input.sourceStation;
  const destination = input.destination || input.destinationStation;
  const startDate = input.startDate || input.journeyDate;
  const endDate = input.endDate || (input.roundTrip === false ? startDate : null);
  const unavailable = { amount: null, source: "Unavailable", provider: null, lastUpdated: null };
  if (!origin || !destination || !startDate || !endDate || !input.travellers) return unavailable;
  const result = await searchTravelPrices({
    origin, destination, startDate, endDate, transport, travellers: input.travellers,
    transportClass: input.transportClass || input.classCode || input.busType,
    trainNumber: input.trainNumber, roundTrip: input.roundTrip !== false,
  });
  const quote = result.selectedQuotes.find((item) => item.category === "transport");
  return quote ? { amount: quote.total, source: quote.classification, provider: quote.provider,
    lastUpdated: quote.retrievedAt, quote } : unavailable;
}

module.exports = {
  getTrainFare: (input) => fareFor("train", input),
  getBusFare: (input) => fareFor("bus", input),
  getFlightFare: (input) => fareFor("flight", input),
};
