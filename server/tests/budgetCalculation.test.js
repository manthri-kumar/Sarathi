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

test("preserves the legacy BudgetService result for chat compatibility", () => {
  const trip = { days: 2, travellers: 3, hotelType: "budget", budget: 10_000, transportDetails: { fare: 500 } };
  assert.deepEqual(Budget.calcCosts(trip), {
    hotelCost: 4800,
    foodCost: 2400,
    transportCost: 1500,
    activitiesCost: 1500,
    roomsNeeded: 2,
    totalCost: 10200,
    transportPerPerson: 500,
    hotelRate: 1200,
    foodRate: 400,
  });
});
