"use strict";

const PRICE_CLASSIFICATIONS = new Set(["live", "published", "estimated", "unavailable"]);
const CATEGORIES = ["transport", "accommodation", "food", "activities", "localTransport", "taxes", "reserve", "other"];

const asPositiveInteger = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : fallback;
};

const normalizeExpense = (input = {}) => {
  const category = CATEGORIES.includes(input.category) ? input.category : "other";
  const amount = input.amount == null || input.amount === "" ? null : Number(input.amount);
  const quantity = input.quantity == null || input.quantity === "" ? 1 : Number(input.quantity);
  const validAmount = amount == null ? null : (Number.isFinite(amount) && amount >= 0 ? amount : null);
  const validQuantity = Number.isFinite(quantity) && quantity >= 0 ? quantity : 1;
  const classification = PRICE_CLASSIFICATIONS.has(input.classification) ? input.classification : (validAmount == null ? "unavailable" : "estimated");

  return {
    id: typeof input.id === "string" && input.id.trim() ? input.id.trim().slice(0, 100) : null,
    category,
    label: typeof input.label === "string" ? input.label.trim().slice(0, 200) : category,
    amount: validAmount,
    quantity: validQuantity,
    total: validAmount == null ? null : Math.round(validAmount * validQuantity * 100) / 100,
    currency: typeof input.currency === "string" && input.currency.trim() ? input.currency.trim().toUpperCase().slice(0, 3) : "INR",
    unit: typeof input.unit === "string" && input.unit.trim() ? input.unit.trim().slice(0, 40) : "total",
    classification,
    sourceIds: Array.isArray(input.sourceIds) ? [...new Set(input.sourceIds.filter((id) => typeof id === "string").slice(0, 20))] : [],
    retrievedAt: input.retrievedAt && !Number.isNaN(Date.parse(input.retrievedAt)) ? new Date(input.retrievedAt).toISOString() : null,
    note: typeof input.note === "string" ? input.note.trim().slice(0, 500) : null,
  };
};

const calculateBudgetPlan = (input = {}) => {
  const travellers = asPositiveInteger(input.travellers, 1) || 1;
  const nights = asPositiveInteger(input.nights, 0);
  const budget = input.budget == null || input.budget === "" ? null : Number(input.budget);
  const currency = typeof input.currency === "string" && input.currency.trim() ? input.currency.trim().toUpperCase().slice(0, 3) : "INR";
  const expenses = (Array.isArray(input.expenses) ? input.expenses : []).map(normalizeExpense);
  const categories = Object.fromEntries(CATEGORIES.map((category) => [category, { total: 0, unavailable: 0, items: [] }]));

  for (const expense of expenses) {
    categories[expense.category].items.push(expense);
    if (expense.total == null || expense.classification === "unavailable" || expense.currency !== currency) {
      categories[expense.category].unavailable += 1;
      continue;
    }
    categories[expense.category].total = Math.round((categories[expense.category].total + expense.total) * 100) / 100;
  }

  const knownTotal = Math.round(CATEGORIES.reduce((sum, category) => sum + categories[category].total, 0) * 100) / 100;
  const mixedCurrencyCount = expenses.filter((expense) => expense.currency !== currency).length;
  const unavailableCount = expenses.filter((expense) => expense.total == null || expense.classification === "unavailable" || expense.currency !== currency).length;
  const perPerson = Math.round((knownTotal / travellers) * 100) / 100;
  const remaining = Number.isFinite(budget) ? Math.round((budget - knownTotal) * 100) / 100 : null;

  return {
    currency,
    travellers,
    nights,
    requestedBudget: Number.isFinite(budget) && budget >= 0 ? budget : null,
    expenses,
    categories,
    knownTotal,
    groupTotal: knownTotal,
    perPersonTotal: perPerson,
    unavailableCount,
    budgetStatus: budget == null ? "unknown" : (unavailableCount > 0 ? "partial" : (remaining >= 0 ? "within" : "exceeded")),
    remaining,
    assumptions: [
      ...(unavailableCount > 0 ? ["Some expenses have no verified amount and are excluded from the known total."] : []),
      ...(mixedCurrencyCount > 0 ? ["Expenses in other currencies are excluded; convert them using a dated exchange rate before comparing budgets."] : []),
    ],
  };
};

const calculateLegacyTrip = (trip = {}, rates = {}) => {
  const hotelRates = rates.hotelRates || { none: 0, budget: 1200, standard: 2500, luxury: 6000 };
  const foodRates = rates.foodRates || { none: 500, budget: 400, standard: 700, luxury: 1200 };
  const days = asPositiveInteger(trip.days, 0);
  const travellers = asPositiveInteger(trip.travellers, 0);
  const hotelType = typeof trip.hotelType === "string" ? trip.hotelType : "none";
  const roomsNeeded = hotelType === "none" ? 0 : Math.ceil((travellers || 1) / 2);
  const hotelCost = (hotelRates[hotelType] || 0) * days * roomsNeeded;
  const foodCost = travellers * days * (foodRates[hotelType] || 0);
  const transportPerPerson = Number(trip.transportDetails?.fare) || 0;
  const transportCost = transportPerPerson * travellers;
  const activitiesCost = trip.budget ? Math.floor(Number(trip.budget) * 0.15) : 1000;
  const totalCost = hotelCost + foodCost + transportCost + activitiesCost;

  return {
    hotelCost,
    foodCost,
    transportCost,
    activitiesCost,
    roomsNeeded,
    totalCost,
    transportPerPerson,
    hotelRate: hotelRates[hotelType],
    foodRate: foodRates[hotelType],
  };
};

const HOTEL_NIGHTLY = { none: 0, budget: 1200, standard: 2500, luxury: 6000 };
const FOOD_DAILY = { none: 400, budget: 400, standard: 650, luxury: 1000 };
const TRANSPORT_ONE_WAY = { bus: 800, train: 1500, car: 2500, bike: 1000, flight: 5000 };
const TRANSPORT_BASE = { bus: 50, train: 100, car: 0, bike: 0, flight: 1800 };
const TRANSPORT_PER_KM = { bus: 1.5, train: 1.8, car: 7, bike: 3, flight: 4.5 };

const estimateTripBudget = (trip = {}) => {
  const days = Number(trip.days);
  const travellers = Number(trip.travellers);
  const requestedBudget = trip.budget == null || trip.budget === "" ? null : Number(trip.budget);
  if (!Number.isInteger(days) || days < 1 || days > 30 || !Number.isInteger(travellers) || travellers < 1 || travellers > 50 ||
    (requestedBudget != null && (!Number.isFinite(requestedBudget) || requestedBudget < 0))) {
    throw new RangeError("Invalid days, travellers or budget");
  }
  const hotelType = HOTEL_NIGHTLY[trip.hotelType] != null ? trip.hotelType : "budget";
  const transport = TRANSPORT_ONE_WAY[trip.transport] != null ? trip.transport : "train";
  const nights = Math.max(0, days - 1);
  const rooms = hotelType === "none" ? 0 : Math.ceil(travellers / 2);
  const legs = trip.roundTrip === false ? 1 : 2;
  const suppliedFare = Number(trip.transportDetails?.fare);
  const distanceKm = Number(trip.distanceKm);
  const routeAllowance = Number.isFinite(distanceKm) && distanceKm > 0 && distanceKm <= 5000
    ? Math.round(TRANSPORT_BASE[transport] + TRANSPORT_PER_KM[transport] * distanceKm) : null;
  const oneWayFare = Number.isFinite(suppliedFare) && suppliedFare > 0 ? suppliedFare : routeAllowance ?? TRANSPORT_ONE_WAY[transport];
  const transportUnits = ["car", "bike"].includes(transport) ? 1 : travellers;
  const transportCost = oneWayFare * transportUnits * legs;
  const hotelCost = HOTEL_NIGHTLY[hotelType] * rooms * nights;
  const foodCost = FOOD_DAILY[hotelType] * travellers * days;
  const activitiesCost = 250 * travellers * days;
  const localTransportCost = ["car", "bike"].includes(transport) ? 0 : 100 * travellers * days;
  const parkingCost = ["car", "bike"].includes(transport) ? 100 * days : 0;
  const subtotal = transportCost + hotelCost + foodCost + activitiesCost + localTransportCost + parkingCost;
  const contingencyCost = Math.round(subtotal * 0.1);
  const totalCost = subtotal + contingencyCost;
  const range = { low: Math.round(totalCost * 0.8), high: Math.round(totalCost * 1.25) };
  const remaining = requestedBudget == null ? null : requestedBudget - totalCost;
  const alternatives = [];
  if (remaining != null && remaining < 0) {
    const add = (label, changes) => {
      const candidate = estimateTripBudget({ ...trip, ...changes, budget: null, transportDetails: changes.transport ? null : trip.transportDetails });
      if (candidate.totalCost < totalCost) alternatives.push({ label, estimatedTotal: candidate.totalCost,
        estimatedSavings: totalCost - candidate.totalCost, withinBudget: candidate.totalCost <= requestedBudget, changes });
    };
    if (hotelType !== "budget") add("Budget accommodation", { hotelType: "budget" });
    if (transport !== "bus") add("Bus travel estimate", { transport: "bus" });
    if (days > 1) add("One fewer day", { days: days - 1 });
  }
  return {
    days, nights, travellers, rooms, roomsNeeded: rooms, transport, hotelType, roundTrip: legs === 2,
    hotelRate: HOTEL_NIGHTLY[hotelType], foodRate: FOOD_DAILY[hotelType],
    transportPerPerson: oneWayFare,
    transportCost, hotelCost, foodCost, activitiesCost, localTransportCost, parkingCost, contingencyCost,
    totalCost, perPersonCost: Math.round(totalCost / travellers), perDayCost: Math.round(totalCost / days),
    oneWayFare, distanceKm: routeAllowance == null ? null : distanceKm,
    range, requestedBudget, remaining,
    budgetStatus: requestedBudget == null ? "unknown" : remaining < 0 ? "exceeded" : "estimated_within",
    alternatives,
    currency: "INR", priceType: "illustrative_estimate", calculatedAt: new Date().toISOString(),
    assumptions: [
      "All rates are illustrative planning allowances, not live booking prices.",
      `Accommodation: ${rooms} room(s) for ${nights} night(s).`,
      `Intercity transport: ${legs === 2 ? "round trip" : "one way"}; ${["car", "bike"].includes(transport) ? "per vehicle" : "per traveller"}.`,
      routeAllowance == null && !(Number.isFinite(suppliedFare) && suppliedFare > 0)
        ? "No route distance was available; intercity cost uses a generic allowance."
        : "Intercity fare is a distance-based or supplied estimate, not a live ticket quote.",
      "Food and activities are per traveller per day; local transport is an allowance when not using a vehicle.",
      "Activities include an unverified entry-fee allowance; vehicle plans include a parking allowance.",
      "A 10% contingency is included. The range is a planning sensitivity band, not a provider price interval.",
    ],
  };
};

module.exports = { PRICE_CLASSIFICATIONS, CATEGORIES, normalizeExpense, calculateBudgetPlan, calculateLegacyTrip, estimateTripBudget };
