"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseDays, tripDates, isBroadOrigin, wantsDestinationHelp, wantsCheaperTrip, suggestedDestination, destinationGuidance, budgetGuidance, hotelGuidance } = require("../services/TripInputService");

test("trip duration parses weeks as seven days and rejects ambiguous or oversized input", () => {
  assert.equal(parseDays("1 week"), 7);
  assert.equal(parseDays("one week"), 7);
  assert.equal(parseDays("7 days"), 7);
  assert.equal(parseDays("1 week and 2 days"), null);
  assert.equal(parseDays("100 days"), null);
});

test("broad Kerala origin requires a city before a priced route", () => {
  assert.equal(isBroadOrigin("kerala"), true);
  assert.equal(isBroadOrigin("Kochi"), false);
});

test("destination uncertainty preserves the trip and does not invent a national route", () => {
  assert.equal(wantsDestinationHelp("i dont have any idea you plan for me"), true);
  assert.equal(wantsDestinationHelp("I don't have an idea; please plan for me within this budget"), true);
  assert.equal(wantsDestinationHelp("i want to visit all of places"), true);
  assert.equal(wantsDestinationHelp("a mix"), true);
  assert.equal(wantsDestinationHelp("Alappuzha"), false);
  assert.equal(suggestedDestination({ source: "Kochi" }), "Alappuzha");
  const answer = destinationGuidance({ source: "Kochi", travellers: 2, days: 7, budget: 6000 });
  assert.match(answer, /2 travellers, 7 days, and ₹6,000 total/);
  assert.match(answer, /₹428 per person per day/);
  assert.match(answer, /starting from \*\*Kochi\*\*/);
  assert.doesNotMatch(answer, /Delhi|Agra|Jaipur|Varanasi/);
});

test("budget follow-up gives an arithmetic ceiling rather than fabricated prices", () => {
  const answer = budgetGuidance({ source: "Kochi", travellers: 2, days: 7, budget: 6000 });
  assert.match(answer, /₹6,000 total/);
  assert.match(answer, /₹428 per person per day/);
  assert.match(answer, /spending ceiling, not a quoted price/);
  assert.match(answer, /destination and travel mode/);
});

test("cheaper and hotel follow-ups use dated offers and reject old allowances", () => {
  assert.equal(wantsCheaperTrip("Make this trip cheaper"), true);
  assert.equal(wantsCheaperTrip("Find a cheaper option"), true);
  const trip = { destination: "Alappuzha", days: 7, hotelType: "budget" };
  const answer = hotelGuidance(trip, { costs: { hotel: 7200 } });
  assert.doesNotMatch(answer, /₹/);
  assert.match(answer, /6 nights/);
  assert.match(answer, /verified room price/);
  const quote = { category: "accommodation", total: 6300, provider: "hotel", classification: "published", retrievedAt: "2027-01-01T12:00Z" };
  assert.match(hotelGuidance(trip, { selectedQuotes: [quote] }), /hotel · published · ₹6,300 total/);
});

test("inclusive dates span month boundaries and reject past or impossible departures", () => {
  const today = "2028-02-28";
  assert.deepEqual(tripDates(today, 3, today), { startDate: today, endDate: "2028-03-01" });
  assert.equal(tripDates("2028-02-27", 2, today), null);
  assert.equal(tripDates("2028-02-30", 2, today), null);
});
