"use strict";

// A schedule is durable. A provider offer, availability flag or booking redirect is not.
const transient = new Set(["pricing", "selectedQuotes", "quotes", "bookingUrl", "openNow", "fare", "price", "costs", "budgetData"]);
function storedPlan(value) {
  if (value == null) return null;
  return JSON.parse(JSON.stringify(value, (key, data) => transient.has(key) ? undefined : data));
}

function getOwnedPlan(Model) {
  return async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: "Invalid plan identifier" });
    const record = await Model.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!record) return res.status(404).json({ error: "Plan not found" });
    return res.json({ ...record, itinerary: storedPlan(record.itinerary), places: storedPlan(record.places) });
  };
}

module.exports = { storedPlan, getOwnedPlan };
