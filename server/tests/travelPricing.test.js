"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeQuote, summarizePricing, searchTravelPrices } = require("../services/pricing/TravelPricingService");

const now = new Date("2027-01-01T12:00:00Z");
const live = { category: "transport", classification: "live", provider: "Licensed provider", label: "Bus", amount: 800,
  taxes: 40, currency: "INR", availability: "available", coverage: "requested_trip", retrievedAt: "2027-01-01T11:59:00Z",
  expiresAt: "2027-01-01T12:05:00Z", sourceUrl: "https://provider.example/quote", bookingUrl: "https://provider.example/book" };

test("only accepts fresh source-backed available prices and includes taxes", () => {
  assert.equal(normalizeQuote(live, now).total, 840);
  assert.equal(normalizeQuote({ ...live, expiresAt: "2027-01-01T11:59:30Z" }, now), null);
  assert.equal(normalizeQuote({ ...live, sourceUrl: "" }, now), null);
  assert.equal(normalizeQuote({ ...live, availability: "unknown" }, now), null);
  assert.equal(normalizeQuote({ ...live, coverage: "one_person_one_way" }, now), null);
  assert.equal(normalizeQuote({ ...live, taxes: null }, now), null);
  assert.equal(normalizeQuote({ ...live, classification: "estimated" }, now), null);
});

test("compares options without adding mutually exclusive fares", () => {
  const result = summarizePricing({ quotes: [live, { ...live, label: "Train", amount: 600 }], now });
  assert.equal(result.quotedSubtotal, 640);
  assert.equal(result.selectedQuotes[0].label, "Train");
});

test("never calls a partial quoted subtotal within budget", () => {
  const result = summarizePricing({ quotes: [live], budget: 6000, now });
  assert.equal(result.quotedSubtotal, 840);
  assert.equal(result.completeTotal, null);
  assert.equal(result.budgetStatus, "incomplete");
  assert.ok(result.missing.includes("accommodation"));
});

test("an already over-budget quote is exceeded even with missing categories", () => {
  assert.equal(summarizePricing({ quotes: [live], budget: 500, now }).budgetStatus, "exceeded");
});

test("provider errors and invalid prices remain unavailable", async () => {
  const providers = [
    { id: "broken", authorized: true, categories: ["transport"], search: async () => { throw new Error("provider down"); } },
    { id: "test", authorized: true, categories: ["transport"], search: async request => [
      { ...live, quoteId: "bus-1", fees: 0, scope: request }, { ...live, quoteId: "bus-2", fees: 0, scope: request, amount: -1 },
    ] },
  ];
  const result = await searchTravelPrices({ budget: 6000, origin: "Kochi", destination: "Alappuzha",
    travellers: 2, transport: "bus", startDate: "2027-01-10", endDate: "2027-01-12" }, { providers, now });
  assert.equal(result.quotes.length, 1);
  assert.equal(result.quotes[0].provider, "test");
  assert.equal(result.budgetStatus, "incomplete");
  assert.deepEqual(result.providerStatus.map((status) => status.status), ["unavailable", "returned"]);
});
