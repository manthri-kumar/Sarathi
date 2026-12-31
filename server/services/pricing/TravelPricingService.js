"use strict";

const REQUIRED_CATEGORIES = ["transport", "accommodation", "food", "activities", "localTransport"];
const MAX_AGE_MS = 15 * 60 * 1000;
const { listProviders } = require("./ProviderRegistry");

function normalizeQuote(input, now = new Date()) {
  if (!input || !REQUIRED_CATEGORIES.includes(input.category)) return null;
  if (input.amount == null || input.taxes == null || input.coverage !== "requested_trip") return null;
  const amount = Number(input.amount);
  const taxes = Number(input.taxes);
  const retrievedAt = Date.parse(input.retrievedAt);
  const expiresAt = input.expiresAt ? Date.parse(input.expiresAt) : retrievedAt + MAX_AGE_MS;
  if (!["live", "published"].includes(input.classification)) return null;
  const valid = Number.isFinite(amount) && amount >= 0 && Number.isFinite(taxes) && taxes >= 0 &&
    input.currency === "INR" && typeof input.provider === "string" && input.provider.trim() &&
    typeof input.sourceUrl === "string" && /^https:\/\//.test(input.sourceUrl) &&
    Number.isFinite(retrievedAt) && retrievedAt <= now.getTime() &&
    Number.isFinite(expiresAt) && expiresAt > now.getTime() &&
    now.getTime() - retrievedAt <= MAX_AGE_MS && input.availability === "available";
  if (!valid) return null;
  return {
    category: input.category,
    classification: input.classification,
    provider: input.provider.trim(),
    label: String(input.label || input.category).slice(0, 160),
    amount,
    taxes,
    total: Math.round((amount + taxes) * 100) / 100,
    currency: "INR",
    availability: "available",
    coverage: "requested_trip",
    retrievedAt: new Date(retrievedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    sourceUrl: input.sourceUrl,
    bookingUrl: typeof input.bookingUrl === "string" && /^https:\/\//.test(input.bookingUrl) ? input.bookingUrl : null,
  };
}

function summarizePricing({ quotes = [], budget = null, now = new Date() } = {}) {
  const validQuotes = quotes.map((quote) => normalizeQuote(quote, now)).filter(Boolean);
  const byCategory = Object.fromEntries(REQUIRED_CATEGORIES.map((category) => [category, validQuotes.filter((quote) => quote.category === category)]));
  const missing = REQUIRED_CATEGORIES.filter((category) => byCategory[category].length === 0);
  const selectedQuotes = REQUIRED_CATEGORIES.map((category) => byCategory[category].sort((a, b) => a.total - b.total)[0]).filter(Boolean);
  const quotedSubtotal = Math.round(selectedQuotes.reduce((sum, quote) => sum + quote.total, 0) * 100) / 100;
  const requestedBudget = budget === "" || budget == null ? null : Number(budget);
  const remainingAfterQuoted = Number.isFinite(requestedBudget) && requestedBudget >= 0 ? Math.round((requestedBudget - quotedSubtotal) * 100) / 100 : null;
  return {
    currency: "INR",
    quotes: validQuotes,
    selectedQuotes,
    missing,
    quotedSubtotal,
    completeTotal: missing.length === 0 ? quotedSubtotal : null,
    remainingAfterQuoted,
    budgetStatus: remainingAfterQuoted == null ? "unknown" : remainingAfterQuoted < 0 ? "exceeded" : missing.length ? "incomplete" : "within",
    note: missing.length ? "The subtotal excludes unavailable expenses. It cannot establish that the trip is within budget." : null,
  };
}

async function searchTravelPrices(request, { providers = listProviders(), now = new Date() } = {}) {
  const entries = providers.filter((provider) => provider.categories.some((category) => REQUIRED_CATEGORIES.includes(category)));
  const results = await Promise.allSettled(entries.map((provider) => provider.search(request)));
  const quotes = [];
  const providerStatus = results.map((result, index) => {
    const provider = entries[index];
    if (result.status === "rejected") return { provider: provider.id, status: "unavailable" };
    const returned = Array.isArray(result.value) ? result.value : [];
    for (const quote of returned) {
      if (!provider.categories.includes(quote?.category)) continue;
      const valid = normalizeQuote({ ...quote, provider: provider.id }, now);
      if (valid) quotes.push(valid);
    }
    return { provider: provider.id, status: returned.length ? "returned" : "empty" };
  });
  return { ...summarizePricing({ quotes, budget: request.budget, now }), providerStatus };
}

module.exports = { REQUIRED_CATEGORIES, MAX_AGE_MS, normalizeQuote, summarizePricing, searchTravelPrices };
