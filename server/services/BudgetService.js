const { estimateTripBudget } = require("./budget/BudgetCalculationService");

const HOTEL_RATES = { none: 0, budget: 1200, standard: 2500, luxury: 6000 };
const FOOD_PER_PERSON = { none: 400, budget: 400, standard: 650, luxury: 1000 };

const calcCosts = (trip) => {
  const estimate = estimateTripBudget(trip);
  return {
    ...estimate,
    roomsNeeded: estimate.rooms,
    transportPerPerson: ["car", "bike"].includes(estimate.transport) ? null : Number(trip.transportDetails?.fare) || null,
    hotelRate: HOTEL_RATES[estimate.hotelType],
    foodRate: FOOD_PER_PERSON[estimate.hotelType],
  };
};

const isExceeded = (trip) => {
  const c = calcCosts(trip);
  return trip.budget != null && c.totalCost > trip.budget;
};

module.exports = { calcCosts, isExceeded, HOTEL_RATES, FOOD_PER_PERSON };
