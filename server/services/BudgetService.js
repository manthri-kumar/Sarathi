const { calculateLegacyTrip } = require("./budget/BudgetCalculationService");

const HOTEL_RATES = { none: 0, budget: 1200, standard: 2500, luxury: 6000 };
const FOOD_PER_PERSON = { none: 500, budget: 400, standard: 700, luxury: 1200 };

const calcCosts = (trip) => {
  return calculateLegacyTrip(trip, { hotelRates: HOTEL_RATES, foodRates: FOOD_PER_PERSON });
};

const isExceeded = (trip) => {
  const c = calcCosts(trip);
  return trip.budget != null && c.totalCost > trip.budget;
};

module.exports = { calcCosts, isExceeded, HOTEL_RATES, FOOD_PER_PERSON };
