const test = require("node:test");
const assert = require("node:assert/strict");
const Budget = require("../services/BudgetService");
const { calculateBudgetPlan, normalizeExpense } = require("../services/budget/BudgetCalculationService");

test("calculates group and per-person totals without treating unavailable values as zero", () => {
  const result = calculateBudgetPlan({
    travellers: 3,
    nights: 2,
    budget: 1_000,
    expenses: [
      { category: "transport", label: "Bus", amount: 300, quantity: 1, classification: "published" },
      { category: "accommodation", label: "Hotel", amount: null, classification: "unavailable" },
      { category: "food", label: "Meals", amount: 100, quantity: 3, classification: "estimated" },
    ],
  });
  assert.equal(result.groupTotal, 300);
  assert.equal(result.perPersonTotal, 100);
  assert.equal(result.unavailableCount, 2);
  assert.equal(result.budgetStatus, "partial");
  assert.equal(result.remaining, 700);
});

test("normalizes expense classifications and quantities deterministically", () => {
  const expense = normalizeExpense({ category: "food", amount: "125.5", quantity: 2, currency: "inr" });
  assert.equal(expense.total, 251);
  assert.equal(expense.currency, "INR");
  assert.equal(expense.classification, "estimated");
});

test("does not add different currencies into an INR budget", () => {
  const result = calculateBudgetPlan({ budget: 500, currency: "INR", expenses: [
    { category: "food", amount: 100, currency: "INR", classification: "published" },
    { category: "transport", amount: 50, currency: "USD" },
  ] });
  assert.equal(result.knownTotal, 100);
  assert.equal(result.unavailableCount, 1);
  assert.equal(result.budgetStatus, "partial");
  assert.match(result.assumptions.join(" "), /currencies/);
});

const Planner = require("../services/TripPlannerService");
const Train = require("../services/TrainService");
const Transport = require("../services/TransportService");
const trip = { source: "Kochi", destination: "Alappuzha", days: 2, travellers: 3, hotelType: "budget",
  budget: 10000, transport: "train", transportDetails: { type: "train", klass: "3AC", fare: 500, source: "Estimated" } };

test("chat never treats legacy fares or route distance as an offer", async () => {
  const { summary } = await Planner.buildSummaryWithPricing({ ...trip, distanceKm: 200 });
  assert.equal(summary.transportDetails.klass, "3AC");
  assert.equal(summary.transportDetails.fare, undefined);
  assert.equal(summary.pricing.completeTotal, null);
  assert.equal(summary.pricing.budgetStatus, "incomplete");
  assert.equal(summary.costs, undefined);
});

test("date-less chats do not search and dated searches pass the correct train and journey scope", async () => {
  let requested;
  const search = async (request) => { requested = request; return { selectedQuotes: [] }; };
  await Budget.pricingForTrip(trip, search);
  assert.equal(requested, undefined);
  await Budget.pricingForTrip({ ...trip, startDate: "2031-01-05", endDate: "2031-01-06", roundTrip: false,
    transportDetails: Train.trainSelection("SL on train 12623") }, search);
  assert.deepEqual(requested, { origin: "Kochi", destination: "Alappuzha", travellers: 3, budget: 10000,
    hotelType: "budget", transport: "train", transportClass: "SL", trainNumber: "12623",
    startDate: "2031-01-05", endDate: "2031-01-06", roundTrip: false });
});

test("travel class menus collect preferences without manufacturing fares", () => {
  assert.equal(Train.trainSelection("2AC").klass, "2AC");
  assert.equal(Train.trainSelection("1 AC").klass, "1AC");
  for (const menu of [Train.trainClassMenu, Transport.busMenu, Transport.flightMenu]) {
    assert.doesNotMatch(menu(100), /₹|INR|estimated/i);
    assert.equal(menu(100), menu(1500));
  }
});
