"use strict";

const { research } = require("../services/researchService");
const { calculateBudgetPlan } = require("../services/budget/BudgetCalculationService");
const { manualExpenses } = require("../services/budget/BudgetIntelligenceService");

const validQuestion = (value) => typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 1_000;

const doResearch = async (req, res) => {
  const { question, entityName, location, requiredFreshness, category, claimType } = req.body || {};
  if (!validQuestion(question)) return res.status(400).json({ error: "A research question between 2 and 1,000 characters is required." });
  try {
    const result = await research(question.trim(), {
      entityName: typeof entityName === "string" ? entityName.trim().slice(0, 200) : null,
      location: location && typeof location === "object" ? location : {},
      requiredFreshness: ["current", "recent", "historical"].includes(requiredFreshness) ? requiredFreshness : null,
      category: typeof category === "string" ? category : "other",
      claimType: typeof claimType === "string" ? claimType : "general",
    });
    return res.json(result);
  } catch (error) {
    console.error("[research] request failed", error.code || "UNKNOWN");
    return res.status(503).json({ error: "Research is temporarily unavailable.", code: "RESEARCH_UNAVAILABLE" });
  }
};

const researchTemple = async (req, res) => {
  const { name, address = "", lat = null, lng = null, question = "Provide sourced history and visiting information." } = req.body || {};
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 200 || !validQuestion(question)) {
    return res.status(400).json({ error: "A valid temple name and research question are required." });
  }
  return doResearch({ ...req, body: { question, entityName: name, location: { address, lat, lng }, category: "official", claimType: "historical", requiredFreshness: "historical" } }, res);
};

const researchTrip = async (req, res) => {
  const { destination, source = "", days, travellers, preferences = "" } = req.body || {};
  if (typeof destination !== "string" || destination.trim().length < 2 || destination.trim().length > 120) return res.status(400).json({ error: "A valid destination is required." });
  const question = `Research attractions, route considerations, transport options, and practical travel information for ${destination.trim()}${source ? ` from ${String(source).slice(0, 120)}` : ""}. Trip length: ${Number(days) || 0} days; travellers: ${Number(travellers) || 0}; preferences: ${String(preferences).slice(0, 300)}.`;
  return doResearch({ ...req, body: { question, entityName: destination.trim(), category: "provider", claimType: "route", requiredFreshness: "recent" } }, res);
};

const planBudget = (req, res) => {
  if (!Array.isArray(req.body?.expenses)) return res.status(400).json({ error: "expenses must be an array." });
  try {
    const manual = manualExpenses(req.body.expenses);
    // A client-supplied classification or source ID is never provider evidence.
    const budget = calculateBudgetPlan({ budget: req.body.budget, travellers: req.body.travellers,
      expenses: manual.entries.map(item => ({ ...item, classification: "estimated" })) });
    // There is no provider inventory on this manual-entry endpoint.
    budget.budgetStatus = "partial";
    budget.remaining = budget.knownTotal = budget.groupTotal = budget.perPersonTotal = null;
    for (const value of Object.values(budget.categories)) value.total = null;
    return res.json({ success: true, budget, manual });
  } catch {
    return res.status(400).json({ error: "Enter valid manual expenses in INR." });
  }
};

module.exports = { doResearch, researchTemple, researchTrip, planBudget };
