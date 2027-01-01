"use strict";

const { tripDates } = require("../TripInputService");
const transportModes = ["train", "bus", "car", "bike", "flight", "walking"];
const hotelTypes = ["budget", "standard", "luxury", "none"];
const interests = ["nature", "temple", "heritage", "beach", "food", "adventure", "family", "shopping", "history"];

function money(value) {
  if (!["number", "string"].includes(typeof value) || !/^\d{1,10}(?:\.\d{1,2})?$/.test(String(value))) return null;
  return Number(value);
}

const integer = (input, max) => ["string", "number"].includes(typeof input) &&
  /^\d+$/.test(String(input)) && Number(input) >= 1 && Number(input) <= max ? Number(input) : null;

const city = value => typeof value === "string" && value.trim().length >= 2 && value.length <= 120 &&
  /[\p{L}]/u.test(value) && !/[\u0000-\u001f<>]/u.test(value) ? value.trim() : null;

// This whitelist is also the provider boundary. Do not forward arbitrary HTTP
// request properties, personal notes, manual expenses or client-supplied quotes.
function pricingRequest(input, { draft = false, discover = false, today } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const origin = city(input.origin);
  const destination = city(input.destination);
  const travellers = integer(input.travellers, 50);
  const budget = input.budget == null || input.budget === "" ? undefined : money(input.budget);
  const { transport, hotelType, roundTrip = true, startDate, endDate, transportClass, trainNumber, interest } = input;
  if ((!origin && (!draft || input.origin || discover)) || (!destination && (!discover || input.destination)) ||
      !travellers || budget === null || typeof roundTrip !== "boolean" || !transportModes.includes(transport) ||
      (hotelType != null && !hotelTypes.includes(hotelType)) ||
      (interest && !interests.includes(interest)) ||
      (transportClass != null && (typeof transportClass !== "string" || !/^[\p{L}\d ._-]{1,30}$/u.test(transportClass))) ||
      (trainNumber != null && (transport !== "train" || typeof trainNumber !== "string" || !/^\d{4,6}$/.test(trainNumber)))) return null;
  const dated = Boolean(startDate || endDate);
  if (!dated && !draft) return null;
  if (dated && (typeof startDate !== "string" || typeof endDate !== "string")) return null;
  const days = integer(input.days ?? ((Date.parse(endDate) - Date.parse(startDate)) / 86400000 + 1), 14);
  if (!days || (dated && tripDates(startDate, days, today)?.endDate !== endDate)) return null;
  const rooms = input.rooms == null || input.rooms === "" ? undefined : integer(input.rooms, travellers);
  if (rooms === null || (rooms && (hotelType === "none" || days === 1))) return null;
  if (input.placeIds != null && (!Array.isArray(input.placeIds) || input.placeIds.length > 12 ||
      input.placeIds.some(id => typeof id !== "string" || !/^[\w.-]{1,240}$/.test(id)))) return null;
  return { origin, destination, days, startDate, endDate, travellers, transport, hotelType: days === 1 ? "none" : hotelType,
    budget, roundTrip, transportClass, trainNumber, rooms, interest: interest || undefined,
    placeIds: input.placeIds?.length ? [...new Set(input.placeIds)] : undefined };
}

module.exports = { pricingRequest, money, integer, city, interests, transportModes, hotelTypes };
