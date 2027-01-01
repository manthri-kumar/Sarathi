"use strict";

const REQUIRED_CATEGORIES = ["transport", "accommodation", "food", "activities", "localTransport"];
const MAX_AGE_MS = 15 * 60 * 1000;
const { listProviders } = require("./ProviderRegistry");
const { money, pricingRequest } = require("./PricingRequest");
const { requestSignal } = require("../ChatRequestContext");

function providerLink(value) {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || !url.hostname.includes(".") ||
        /(?:^127\.|^0\.|^10\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[01])\.|^169\.254\.|\.local$)/i.test(url.hostname) ||
        [...url.searchParams.keys()].some(key => /^(?:api_?key|access_token|key|secret|password)$/i.test(key))) return null;
    return url.href;
  } catch { return null; }
}

function scopeFor(input, request, strict) {
  const supplied = input.scope ?? input;
  if (!supplied || typeof supplied !== "object" || Array.isArray(supplied)) return null;
  const fields = ["origin", "destination", "startDate", "endDate", "travellers"];
  if (input.category === "transport") fields.push("transport", "roundTrip", "transportClass", "trainNumber");
  if (input.category === "accommodation") fields.push("rooms", "hotelType");
  if (["activities", "localTransport"].includes(input.category)) fields.push("placeIds");
  const scope = {};
  for (const key of fields) {
    const expected = request?.[key];
    const actual = supplied[key] ?? input[key];
    if (expected != null && ((strict && actual == null) ||
        (actual != null && JSON.stringify(actual) !== JSON.stringify(expected)) ||
        (input[key] != null && JSON.stringify(input[key]) !== JSON.stringify(expected)))) return null;
    if (expected != null || actual != null) scope[key] = expected ?? actual;
  }
  if (request && input.category === "accommodation" &&
      (request.hotelType === "none" || request.days === 1 || (strict && !request.rooms))) return null;
  if (input.availableSeats != null && (!Number.isInteger(input.availableSeats) || input.availableSeats < (request?.travellers || 1))) return null;
  if (input.availableRooms != null && (!Number.isInteger(input.availableRooms) || input.availableRooms < (request?.rooms || 1))) return null;
  return scope;
}

function normalizeQuote(input, now = new Date(), request = null, strict = false) {
  if (!input || !REQUIRED_CATEGORIES.includes(input.category)) return null;
  if (input.coverage !== "requested_trip") return null;
  const amount = money(input.amount);
  const taxes = money(input.taxes);
  const fees = input.fees === undefined && !strict ? 0 : money(input.fees);
  if (amount == null || taxes == null || fees == null) return null;
  const total = Math.round((amount + taxes + fees) * 100) / 100;
  if (input.total != null && money(input.total) !== total) return null;
  const scope = scopeFor(input, request, strict);
  const quoteId = typeof input.quoteId === "string" && input.quoteId.trim().length <= 200 ? input.quoteId.trim() : null;
  if (!scope || (strict && (!quoteId || !input.expiresAt))) return null;
  const timestamp = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
  const retrievedAt = timestamp(input.retrievedAt);
  const expiresAt = Math.min(input.expiresAt == null ? Infinity : timestamp(input.expiresAt), retrievedAt + MAX_AGE_MS);
  if (!["live", "published"].includes(input.classification)) return null;
  const valid = Number.isFinite(amount) && amount >= 0 && Number.isFinite(taxes) && taxes >= 0 &&
    input.currency === "INR" && typeof input.provider === "string" && input.provider.trim() &&
    providerLink(input.sourceUrl) &&
    Number.isFinite(retrievedAt) && retrievedAt <= now.getTime() &&
    Number.isFinite(expiresAt) && expiresAt > now.getTime() &&
    now.getTime() - retrievedAt <= MAX_AGE_MS && input.availability === "available";
  if (!valid) return null;
  return {
    category: input.category,
    quoteId,
    scope,
    classification: input.classification,
    provider: input.provider.trim(),
    label: typeof input.label === "string" ? input.label.slice(0, 160) : input.category,
    amount,
    taxes,
    fees,
    total,
    currency: "INR",
    availability: "available",
    coverage: "requested_trip",
    retrievedAt: new Date(retrievedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    sourceUrl: providerLink(input.sourceUrl),
    bookingUrl: providerLink(input.bookingUrl),
  };
}

function summarizePricing({ quotes = [], budget = null, now = new Date(), request = null } = {}) {
  const requiredCategories = REQUIRED_CATEGORIES.filter(category => !(category === "accommodation" &&
    (request?.hotelType === "none" || request?.days === 1)) && !(category === "transport" && request?.dayPlan));
  const validQuotes = quotes.map(quote => normalizeQuote(quote, now, request)).filter(quote => quote && requiredCategories.includes(quote.category));
  const byCategory = Object.fromEntries(requiredCategories.map(category => [category,
    validQuotes.filter(quote => quote.category === category).sort((a, b) => a.total - b.total)]));
  const missing = requiredCategories.filter(category => !byCategory[category].length);
  const selectedQuotes = requiredCategories.map(category => byCategory[category][0]).filter(Boolean);
  const quotedSubtotal = selectedQuotes.length ? Math.round(selectedQuotes.reduce((sum, quote) => sum + quote.total, 0) * 100) / 100 : null;
  const requestedBudget = money(budget);
  const remainingAfterQuoted = requestedBudget != null && quotedSubtotal != null ? Math.round((requestedBudget - quotedSubtotal) * 100) / 100 : null;
  return {
    currency: "INR",
    requiredCategories,
    requestedBudget,
    quotes: validQuotes,
    selectedQuotes,
    missing,
    quotedSubtotal,
    completeTotal: missing.length === 0 ? quotedSubtotal : null,
    remainingAfterQuoted,
    budgetStatus: requestedBudget == null ? "unknown" : remainingAfterQuoted < 0 ? "exceeded" : missing.length ? "incomplete" : "within",
    note: missing.length ? "The subtotal excludes unavailable expenses. It cannot establish that the trip is within budget." : null,
  };
}

async function invoke(provider, request, signal, timeoutMs) {
  const combined = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]);
  combined.throwIfAborted();
  let abort;
  const cancelled = new Promise((_, reject) => {
    abort = () => reject(combined.reason);
    combined.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([provider.search(structuredClone(request), { signal: combined }), cancelled]);
  } finally {
    combined.removeEventListener("abort", abort);
  }
}

async function searchTravelPrices(input, options = {}) {
  const { providers = listProviders(), signal = requestSignal(), timeoutMs = 6000 } = options;
  const today = options.now?.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
  const request = pricingRequest(input, { today });
  if (!request) return { ...summarizePricing({ budget: input?.budget }), providerStatus: [], reason: "incomplete_request" };
  if (options.dayPlan && request.days === 1) request.dayPlan = true;
  const entries = providers.filter(provider => provider.authorized === true && !provider.demo &&
    (!options.comparison || provider.comparisonAllowed === true) &&
    provider.categories.some(category => REQUIRED_CATEGORIES.includes(category))).slice(0, 6);
  const results = await Promise.allSettled(entries.map(provider => invoke(provider, request, signal, timeoutMs)));
  signal?.throwIfAborted();
  const now = options.now || new Date();
  const quotes = [];
  const providerStatus = results.map((result, index) => {
    const provider = entries[index];
    if (result.status === "rejected") return { provider: provider.id,
      status: result.reason?.name === "TimeoutError" ? "timeout" : (result.reason?.status ?? result.reason?.response?.status) === 429 ? "rate_limited" : "unavailable" };
    const returned = Array.isArray(result.value) ? result.value.slice(0, 50) : [];
    const before = quotes.length;
    for (const quote of returned) {
      if (!provider.categories.includes(quote?.category)) continue;
      const valid = normalizeQuote({ ...quote, provider: provider.id }, now, request, provider.authorized === true);
      if (valid && !quotes.some(other => valid.quoteId && other.quoteId === valid.quoteId &&
          other.provider === provider.id && other.category === valid.category)) quotes.push(valid);
    }
    return { provider: provider.id, status: quotes.length > before ? "returned" : returned.length ? "rejected" : "empty" };
  });
  return { ...summarizePricing({ quotes, budget: request.budget, now, request }), providerStatus,
    reason: entries.length ? null : "no_provider" };
}

module.exports = { REQUIRED_CATEGORIES, MAX_AGE_MS, normalizeQuote, summarizePricing, searchTravelPrices };
