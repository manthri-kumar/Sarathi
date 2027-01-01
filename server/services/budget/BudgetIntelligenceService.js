"use strict";

const { pricingRequest, city, money, integer, hotelTypes, transportModes } = require("../pricing/PricingRequest");
const { searchTravelPrices, summarizePricing } = require("../pricing/TravelPricingService");
const { tripDates } = require("../TripInputService");
const { prepareTurn, languageFor, choose } = require("../ChatLanguageService");

// Editorial route ideas only. No travel duration, availability or affordability
// is inferred from the order of these suggestions.
const ideas = {
  visakhapatnam: [["Araku Valley", "nature"], ["Bheemunipatnam", "beach"], ["Srikakulam", "temple"]],
  kochi: [["Alappuzha", "nature"], ["Thrissur", "temple"], ["Fort Kochi", "heritage"]],
  bengaluru: [["Mysuru", "heritage"], ["Nandi Hills", "nature"], ["Lepakshi", "temple"]],
  hyderabad: [["Warangal", "heritage"], ["Ananthagiri Hills", "nature"], ["Yadadri", "temple"]],
  delhi: [["Agra", "heritage"], ["Mathura", "temple"], ["Bharatpur", "nature"]],
  chennai: [["Mahabalipuram", "heritage"], ["Kanchipuram", "temple"], ["Puducherry", "beach"]],
  mumbai: [["Lonavala", "nature"], ["Alibag", "beach"], ["Nashik", "temple"]],
  vijayawada: [["Amaravati", "heritage"], ["Mangalagiri", "temple"], ["Machilipatnam", "beach"]],
};
const aliases = new Map([
  ["vizag", "visakhapatnam"], ["విశాఖపట్నం", "visakhapatnam"], ["विशाखापत्तनम", "visakhapatnam"],
  ["కొచ్చి", "kochi"], ["कोच्चि", "kochi"], ["cochin", "kochi"], ["bangalore", "bengaluru"],
  ["హైదరాబాద్", "hyderabad"], ["हैदराबाद", "hyderabad"], ["new delhi", "delhi"], ["दिल्ली", "delhi"],
]);
function alternatives(origin, interest, exclude, supplied = []) {
  const key = (origin || "").trim().toLowerCase();
  const lookup = aliases.get(key) || key;
  const local = Object.hasOwn(ideas, lookup) ? ideas[lookup] : [];
  const ranked = [...local].sort((a, b) => Number(b[1] === interest) - Number(a[1] === interest));
  const seen = new Set([key, exclude?.toLowerCase()]);
  return [...supplied, ...ranked.map(item => item[0])].filter(name => {
    if (seen.has(name.toLowerCase())) return false;
    seen.add(name.toLowerCase());
    return true;
  }).slice(0, 3);
}

function manualExpenses(items) {
  if (!Array.isArray(items) || items.length > 32) throw new RangeError("Enter up to 32 expenses.");
  const entries = items.map(item => {
    const amount = money(item?.amount);
    const quantity = integer(item?.quantity ?? 1, 1000);
    if (amount == null || !quantity || (item.currency && item.currency !== "INR"))
      throw new RangeError("Enter a valid INR amount and quantity for each expense.");
    const label = typeof item.label === "string" && item.label.trim() ? item.label.trim().slice(0, 80) : "Your expense";
    return { label, amount, quantity, currency: "INR", classification: "user_entered",
      total: Math.round(amount * 100) * quantity / 100 };
  });
  const total = entries.reduce((n, entry) => n + Math.round(entry.total * 100), 0);
  if (!Number.isSafeInteger(total)) throw new RangeError("Expense total exceeds the supported range.");
  return { entries, total: entries.length ? total / 100 : null, currency: "INR" };
}

async function pricingForPlan(input, options = {}) {
  if (input.origin && input.destination && input.startDate && input.endDate && input.transport)
    return searchTravelPrices(input, options);
  return { ...summarizePricing({ request: input, budget: input.budget }), providerStatus: [], reason: "incomplete_request" };
}

function variants(input, options = {}) {
  const discover = input.mode === "budget";
  const today = options.now?.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
  const base = pricingRequest(input, { draft: true, discover, today });
  if (!base || base.budget == null || (input.mode && !["budget", "destination"].includes(input.mode)) ||
      (input.flexibleDates != null && typeof input.flexibleDates !== "boolean") ||
      (input.flexibleDates && !base.startDate) || (input.compareTransport && !transportModes.includes(input.compareTransport)) ||
      (input.compareHotel && !hotelTypes.includes(input.compareHotel))) throw new RangeError("Check cities, travel dates, travellers, rooms and budget.");
  const userChoices = input.alternatives ?? [];
  if (!Array.isArray(userChoices) || userChoices.length > 3 || userChoices.some(name => !city(name)))
    throw new RangeError("Choose up to three alternative cities.");
  const others = alternatives(base.origin, base.interest, base.destination, userChoices.map(city));
  if (!base.destination) base.destination = others.shift();
  if (!base.destination) return [];

  const cases = [base];
  const changeTransport = input.compareTransport && input.compareTransport !== base.transport;
  const changeHotel = base.days > 1 && input.compareHotel && input.compareHotel !== base.hotelType;
  if (changeTransport) cases.push({ ...base, transport: input.compareTransport, transportClass: undefined, trainNumber: undefined });
  if (changeHotel) {
    for (const plan of [...cases]) cases.push({ ...plan, hotelType: input.compareHotel, rooms: input.compareHotel === "none" ? undefined : plan.rooms });
  }
  if (input.flexibleDates) {
    for (const delta of [-1, 1]) {
      const shift = new Date(Date.parse(base.startDate) + delta * 86400000).toISOString().slice(0, 10);
      const dates = tripDates(shift, base.days, today);
      if (dates) cases.push({ ...base, ...dates, trainNumber: undefined });
    }
  }
  if (discover || input.compareDestinations === true || userChoices.length) {
    for (const destination of others) cases.push({ ...base, destination, trainNumber: undefined, placeIds: undefined });
  }
  return cases;
}

async function compareBudgetPlans(input, options = {}) {
  const cases = variants(input, options);
  const manual = manualExpenses(input.manualExpenses ?? []);
  const rows = [];
  // Limit inventory scans to the requested comparison axes. Automated
  // comparisons additionally require explicit permission from each provider.
  for (let i = 0; i < cases.length; i += 3) {
    const batch = await Promise.all(cases.slice(i, i + 3).map(async request => ({
      request, pricing: await pricingForPlan(request, { ...options, comparison: true, timeoutMs: options.timeoutMs ?? 3500 }),
    })));
    rows.push(...batch);
  }
  const now = options.now || new Date();
  let cheapestIndex = null;
  for (const [i, row] of rows.entries()) {
    const { request, pricing } = row;
    row.pricing = { ...pricing, ...summarizePricing({ quotes: pricing.quotes, request, budget: request.budget, now }) };
    if (row.pricing.completeTotal != null &&
        (cheapestIndex === null || row.pricing.completeTotal < rows[cheapestIndex].pricing.completeTotal)) cheapestIndex = i;
  }
  return { comparisons: rows, cheapestIndex, manual, reason: cases.length ? null : "choose_destinations" };
}

// A budget-first chat can start with a duration and spending limit. Keep the
// destination unset until the user chooses one and the planner collects dates.
function budgetDiscoveryForChat(session, message) {
  const choices = session.trip?.destinationIdeas;
  const selection = message.trim().match(/^(?:option |choose |the )?(1|2|3|first|second|third|पहला|दूसरा|तीसरा|మొదటి|రెండో|మూడో)(?: option| one| विकल्प| ఎంపిక)?[.!?]?$/iu);
  if (session.step === "destination" && Array.isArray(choices) && selection) {
    const slot = /^(?:1|first|पहला|మొదటి)$/iu.test(selection[1]) ? 0 : /^(?:2|second|दूसरा|రెండో)$/iu.test(selection[1]) ? 1 : 2;
    if (choices[slot]) {
      session.language = languageFor(message, session.language);
      session.trip.destination = choices[slot];
      delete session.trip.destinationIdeas;
      session.activeCity = session.conversationCity = session.trip.destination;
      return { raw: message, advance: true, prefix: session.trip.destination + "\n\n" };
    }
  }
  if (!/(?:where (?:can|should|could) (?:i|we)|which destinations?|places? (?:can|to) (?:visit|go)|कहाँ जा|ఎక్కడికి వెళ్)/iu.test(message) ||
      !/(?:₹|\brs\b|\binr\b|budget|बजट|బడ్జెట్)/iu.test(message)) return null;
  const draft = { language: session.language };
  const normalized = message.replace(/\s+/g, " ");
  const result = prepareTurn(draft, "Plan a trip " + normalized);
  if (result.reply) return result;
  if (!draft.trip?.budget) return null;
  const origin = draft.trip.source || city(normalized.match(/([\p{L}\p{M}.-]+)\s+(?:से|నుంచి|నుండి)/u)?.[1]) || session.trip?.source;
  const suggestions = alternatives(origin, draft.trip?.interest || session.trip?.interest);
  const say = (...values) => choose(draft.language, ...values);
  const trip = { ...draft.trip, source: origin, destination: null, destinationIdeas: suggestions };
  for (const key of ["days", "travellers", "hotelType", "transport", "preferences", "startDate", "skipDates"]) {
    if (trip[key] == null && session.trip?.[key] != null) trip[key] = session.trip[key];
  }
  if (trip.startDate && trip.days) Object.assign(trip, tripDates(trip.startDate, trip.days) || { startDate: null, endDate: null });
  if (!origin || !suggestions.length) return {raw:message,reply:say(
    "I need a starting city with supported destination ideas, or a destination to compare. Which city should I use?",
    "शुरुआती शहर या तुलना के लिए गंतव्य बताएं।","ప్రారంభ నగరం లేదా గమ్యస్థానం చెప్పండి.")};
  Object.assign(session, { language: draft.language, trip, step: "destination", activeCity: origin, conversationCity: origin,
    activePlace: null, activePlaceType: null, activePlaceId: null, lastNearbyResults: [], lastNearbyIntent: null, activeTopic: null });
  return { raw: message, reply: [
    say("Your budget ", "आपका बजट ", "మీ బడ్జెట్ ") + "₹" + trip.budget.toLocaleString("en-IN") + " · " + origin,
    say("I can't verify affordability without complete current prices.", "मौजूदा कीमतें मिले बिना बजट की पुष्टि नहीं हो सकती।", "పూర్తి ధరలు లేకుండా బడ్జెట్ సరిపోతుందో చెప్పలేను."),
    suggestions.map((name, i) => (i + 1) + ". " + name).join("\n"),
    say("Choose a destination by name or number.", "गंतव्य का नाम या क्रमांक दें।", "గమ్యస్థానం పేరు లేదా సంఖ్య చెప్పండి."),
  ].filter(Boolean).join("\n\n") };
}

module.exports = { pricingForPlan, variants, compareBudgetPlans, manualExpenses, budgetDiscoveryForChat };
