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
    if (expense.total == null || !["live", "published"].includes(expense.classification) || expense.currency !== currency) {
      categories[expense.category].unavailable += 1;
      continue;
    }
    categories[expense.category].total = Math.round((categories[expense.category].total + expense.total) * 100) / 100;
  }

  const knownTotal = Math.round(CATEGORIES.reduce((sum, category) => sum + categories[category].total, 0) * 100) / 100;
  const mixedCurrencyCount = expenses.filter((expense) => expense.currency !== currency).length;
  const unavailableCount = expenses.filter((expense) => expense.total == null || !["live", "published"].includes(expense.classification) || expense.currency !== currency).length;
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
      ...(unavailableCount > 0 ? ["Estimated or unavailable expenses are excluded from the known total."] : []),
      ...(mixedCurrencyCount > 0 ? ["Expenses in other currencies are excluded; convert them using a dated exchange rate before comparing budgets."] : []),
    ],
  };
};

module.exports = { PRICE_CLASSIFICATIONS, CATEGORIES, normalizeExpense, calculateBudgetPlan };
