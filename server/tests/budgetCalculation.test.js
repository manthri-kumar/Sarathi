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
  assert.equal(result.groupTotal, 600);
  assert.equal(result.perPersonTotal, 200);
  assert.equal(result.unavailableCount, 1);
  assert.equal(result.budgetStatus, "partial");
  assert.equal(result.remaining, 400);
});

test("normalizes expense classifications and quantities deterministically", () => {
  const expense = normalizeExpense({ category: "food", amount: "125.5", quantity: 2, currency: "inr" });
  assert.equal(expense.total, 251);
  assert.equal(expense.currency, "INR");
  assert.equal(expense.classification, "estimated");
});

test("does not add different currencies into an INR budget", () => {
  const result = calculateBudgetPlan({ budget: 500, currency: "INR", expenses: [
    { category: "food", amount: 100, currency: "INR" },
    { category: "transport", amount: 50, currency: "USD" },
  ] });
  assert.equal(result.knownTotal, 100);
  assert.equal(result.unavailableCount, 1);
  assert.equal(result.budgetStatus, "partial");
  assert.match(result.assumptions.join(" "), /currencies/);
});

test("chat budget uses the same room-night and round-trip units", () => {
  const trip = { days: 2, travellers: 3, hotelType: "budget", budget: 10_000, transportDetails: { fare: 500 } };
  const estimate = Budget.calcCosts(trip);
  assert.equal(estimate.hotelCost, 2400);
  assert.equal(estimate.transportCost, 3000);
  assert.equal(estimate.localTransportCost, 600);
  assert.equal(estimate.contingencyCost, 990);
  assert.equal(estimate.totalCost, 10890);
  assert.equal(estimate.perPersonCost, 3630);
  assert.equal(estimate.budgetStatus, "exceeded");
});

test("car cost is per vehicle and alternatives are calculated, not claimed", () => {
  const { estimateTripBudget } = require("../services/budget/BudgetCalculationService");
  const two = estimateTripBudget({ days: 3, travellers: 2, budget: 8000, transport: "car", hotelType: "standard" });
  const four = estimateTripBudget({ days: 3, travellers: 4, budget: 8000, transport: "car", hotelType: "standard" });
  assert.equal(two.transportCost, four.transportCost);
  assert.equal(four.rooms, 2);
  assert.equal(four.totalCost, four.transportCost + four.hotelCost + four.foodCost + four.activitiesCost + four.localTransportCost + four.parkingCost + four.contingencyCost);
  assert.ok(four.alternatives.every((option) => option.estimatedTotal < four.totalCost));
  assert.equal(four.budgetStatus, "exceeded");
});

test("route distance changes the allowance and daily total remains reconciled", () => {
  const { estimateTripBudget } = require("../services/budget/BudgetCalculationService");
  const near = estimateTripBudget({ days: 2, travellers: 2, transport: "bus", hotelType: "budget", distanceKm: 100 });
  const far = estimateTripBudget({ days: 2, travellers: 2, transport: "bus", hotelType: "budget", distanceKm: 500 });
  assert.equal(near.oneWayFare, 200);
  assert.equal(near.transportCost, 800);
  assert.ok(far.transportCost > near.transportCost);
  assert.equal(near.perDayCost, Math.round(near.totalCost / 2));
});
