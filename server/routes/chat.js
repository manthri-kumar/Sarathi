"use strict";

const express     = require("express");
const router      = express.Router();
const ChatSession = require("../models/ChatSession");
const ChatConversation = require("../models/ChatConversation");
const { archiveSession, restoreSession } = require("../services/ChatArchiveService");
const mongoose = require("mongoose");
const Turns = require("../services/ChatTurns");
const Language = require("../services/ChatLanguageService");
const { budgetDiscoveryForChat } = require("../services/budget/BudgetIntelligenceService");
const chatTransport = require("../services/ChatTransport");
const { isHeritageQuestion, guideAnswer } = require("../services/research/heritageGuide");
const { createHash } = require("node:crypto");
const { chatRequestContext, requestSignal, setChatLanguage } = require("../services/ChatRequestContext");
const Trip = require("../models/Trip");
const C           = require("../services/ConversationService");
const Ctx         = require("../services/ContextService");
const TripInput   = require("../services/TripInputService");
const requireAuth = require("../middleware/authMiddleware");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const { makeSuggestions } = require("../services/ChatSuggestionService");

const historyText = (payload) => {
  if (typeof payload?.reply === "string") return payload.reply.slice(0, 3000);
  if (payload?.type === "places" && Array.isArray(payload.data)) {
    return `Found places: ${payload.data.slice(0, 6).map((item) => item?.name).filter(Boolean).join(", ")}`;
  }
  if (payload?.type === "itinerary") return "Generated an itinerary for the active trip.";
  if (payload?.type === "tripSummary") return `Reviewed the trip to ${payload.summary?.to || "the destination"}. Price coverage: ${payload.summary?.pricing?.budgetStatus || "unavailable"}.`;
  return "";
};

const NEARBY_KEYWORD = {
  nearby_temple:   "hindu temple",
  nearby_food:     "restaurant",
  nearby_hotel:    "hotel",
  nearby_parking:  "parking",
  nearby_hospital: "hospital",
  nearby_bank:     "bank",
  nearby_fuel:     "gas station",
  nearby_general:  "tourist attraction",
};

const loadSession = async (userId) => {
  let s = await ChatSession.findOne({ userId });
  if (!s) s = await ChatSession.create({ userId, step: null, trip: {}, history: [] });
  return s;
};

const saveSession = async (s) => {
  requestSignal()?.throwIfAborted();
  s.revision = (s.revision || 0) + 1;
  s.updatedAt = new Date();
  s.markModified("trip");
  s.markModified("history");
  s.markModified("transcript");
  await s.save();
};

// The same request may arrive again after a disconnect between the trip
// and session writes. A per-account request ID makes the insert idempotent.
const saveTripOnce = async (userId, requestId, data) => {
  if (!requestId) return Trip.create(data);
  const _id = createHash("sha256").update(userId + ":" + requestId).digest("hex").slice(0, 24);
  return Trip.findOneAndUpdate({ _id, userId }, { $setOnInsert: data }, { upsert: true, new: true });
};

const advance = async (s, prefix = "") => {
  s.step = C.nextStep(s.trip);
  if (s.step === "transport" && s.trip.transport) {
    s.step = { train: "train_class", bus: "bus_type", car: "car_fuel", flight: "flight_class" }[s.trip.transport] || "transport";
    await C.ensureRoute(s.trip);
    return { reply: prefix + repromptFor(s.step, s.trip).trim(), plannerStep: s.step };
  }
  if (s.step === "summary") return C.Planner.buildSummaryWithPricing(s.trip);
  return { reply: prefix + C.QUESTION[s.step], plannerStep: s.step };
};

const continueItinerary = async (session) => {
  const trip = session.trip;
  const payload = await C.Planner.buildItinerary(trip);
  if (payload.data.some(day => day.schedule.length)) {
    session.trip.itinerary = { ...payload, pricing: undefined };
    const next = C.nextStep(trip);
    session.step = next === "summary" ? "completed" : next;
  }
  return payload;
};

const finalizeTransport = (s, details) => {
  s.trip.transportDetails = details;
  return advance(s);
};

/* ── FIX: repromptFor now takes the trip object too, so a session
   parked at train_class/bus_type/flight_class — steps that were
   never in C.QUESTION because their prompts come from dedicated
   menu builders — gets a real, correct menu instead of the vague
   generic fallback text. Previously ANY off-topic message while
   stuck at one of these three steps produced that generic string,
   which is exactly what screenshot 1/2 showed. ── */
const repromptFor = (step, trip) => {
  if (step === "summary") {
    return "\n\nWhenever you're ready — tap **Confirm** to generate your itinerary, or an Edit button to change a detail.";
  }
  if (step === "train_class")  return `\n\n${C.Train.trainClassMenu(trip?.distanceKm)}`;
  if (step === "bus_type")     return `\n\n${C.T.busMenu(trip?.distanceKm)}`;
  if (step === "flight_class") return `\n\n${C.T.flightMenu(trip?.distanceKm)}`;
  if (C.QUESTION[step]) return `\n\n${C.QUESTION[step]}`;
  return "\n\nWhenever you're ready, let's continue with your trip — just pick from the options above.";
};

const GREETINGS = [
  "Hi there! 👋 What can I help you with today?",
  "Hello! Ready to plan your next trip or explore somewhere nearby?",
  "Hey! How can I help with your travel plans?",
  "Namaste 🙏 What would you like to explore today?",
];
const pickGreeting = () => GREETINGS[Math.floor(Math.random() * GREETINGS.length)];

const buildRangeLabel = (radiusUsed, expanded) => {
  if (radiusUsed == null) return null;
  const kmLabel = radiusUsed >= 1000 ? `${(radiusUsed / 1000).toString().replace(/\.0$/, "")} km` : `${radiusUsed} m`;
  return expanded ? `Only a few results nearby — showing within ${kmLabel}` : `Within ${kmLabel}`;
};

const runNearbySearch = async (intent, raw, lat, lng, city, activeCity) => {
  const placeCity     = C.extractPlaceFromQuery(raw) || activeCity || city;
  const useCurrentLocation = /\bnear me\b|current location/i.test(raw);
  if (useCurrentLocation && (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) ||
      lat == null || lng == null || Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180)) {
    return { needsLocation: true };
  }
  const searchLat = useCurrentLocation || !placeCity || placeCity === city ? lat : null;
  const searchLng = useCurrentLocation || !placeCity || placeCity === city ? lng : null;
  const radiusMetres  = C.extractRadius(raw);
  const explicit      = C.hasExplicitRadius(raw);
  const placeType     = intent.replace("nearby_", "");

  if (intent === "nearby_named") {
    const name = C.extractNamedPlaceQuery(raw);
    console.log(`[CHAT] nearby_named → queryLength=${name.length}`);
    const data = await C.searchNamedPlaceNearby(name, searchLat, searchLng, placeCity);
    return { data, placeType: "named", placeCity, radiusUsed: null, expanded: false, rangeLabel: null };
  }

  const keyword = NEARBY_KEYWORD[intent] || C.extractPlaceKeyword(raw, "tourist attraction");
  console.log(`[CHAT] nearby → intent=${intent} radius=${radiusMetres}m explicit=${explicit}`);

  const { results, radiusUsed, expanded } = await C.fetchNearby(
    searchLat, searchLng, keyword, placeCity, radiusMetres, { explicitRadius: explicit, sortBy: "distance" }
  );

  return {
    data: results,
    placeType,
    placeCity,
    radiusUsed,
    expanded,
    rangeLabel: buildRangeLabel(radiusUsed, expanded),
  };
};

/* ── FIX: shared trip-(re)start builder — used both by the fresh
   intent==="trip" path (not in flow) and the new mid-flow escape
   hatch below, so "plan a trip [to X]" behaves identically whether
   it's the first message or a restart of an abandoned/stuck one. ── */
const startNewTrip = async (raw, lat, lng, city) => {
  const slots = await C.extractTripSlots(raw);
  const origin = typeof slots.source === "string" ? slots.source.trim() : (lat && lng && typeof city === "string" ? city : null);
  const days = TripInput.parseDays(slots.days);
  const dates = TripInput.tripDates(raw.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0], days);
  const trip = {
    ...dates,
    roundTrip: !/\bone[- ]way\b/i.test(raw),
    sourceRegion:     TripInput.isBroadOrigin(origin) ? origin : null,
    source:           TripInput.isBroadOrigin(origin) ? null : origin,
    destination:      typeof slots.destination === "string" ? slots.destination.trim() : "",
    travellers:       Number.isInteger(slots.travellers) && slots.travellers >= 1 && slots.travellers <= 50 ? slots.travellers : null,
    days,
    budget:           slots.budget      ?? undefined,
    tripType:         slots.tripType    || "general",
    transport:        "",
    hotelType:        "",
    distanceKm:       null,
    travelTime:       null,
    transportDetails: {},
    carFuelType:      null,
  };
  return { trip, slots };
};

router.get("/session/:userId", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(400).json({ error: "userId is required." });

    const s = await ChatSession.findOne({ userId });
    if (!s) {
      return res.json({ revision: 0, step: null, trip: {}, history: [], hasActiveTrip: false });
    }

    return res.json({
      step: s.step || null,
      revision: s.revision || 0,
      trip: Turns.stateOf(s).trip,
      history: Turns.publicHistory(Turns.entries(s)),
      hasActiveTrip: C.isTripActive(s),
    });
  } catch (err) {
    console.error("[chat session peek] error:", err.message);
    return res.status(500).json({ error: "Couldn't load session." });
  }
});

async function answer(s, raw, { userId, lat, lng, city, requestId }) {
    const lower = raw.toLowerCase();
    const now = new Date(
      new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
    );
    const currentDay  = now.toLocaleDateString("en-IN", { weekday: "long" });
    const currentDate = now.toLocaleDateString("en-IN", {
      day: "numeric", month: "long", year: "numeric",
    });
    const currentTime = now.toLocaleTimeString("en-IN", {
      hour: "numeric", minute: "2-digit", hour12: true,
    });

    if (/^(day|today day|what day is today|which day is today)$/i.test(lower))
      return { reply: `📅 Today is **${currentDay}**.` };
    if (/today.?s date|current date|date today|what is today's date/i.test(lower))
      return { reply: `📅 Today's date is **${currentDate}**.` };
    if (/current time|what time is it|time now|current time now/i.test(lower))
      return { reply: `⏰ Current time is **${currentTime}**.` };
    if (/^(today|what is today|date and day)$/i.test(lower))
      return { reply: `📅 Today is **${currentDay}, ${currentDate}**.` };

    // Explicit updates take precedence over the budget inquiry and generic AI fallbacks.
    const newBudget = raw.replace(/,/g, "").match(/^(?:change|update|set|increase|reduce) (?:my |the )?budget (?:to )?(?:₹|inr|rs\.?)?\s*(\d+)\s*(k)?$/i);
    if (newBudget && s.trip?.destination) {
      const amount = Number(newBudget[1]) * (newBudget[2] ? 1000 : 1);
      if (!Number.isSafeInteger(amount) || amount < 1) return { reply: "Enter a positive whole amount in rupees." };
      s.trip.budget = amount;
      s.trip.itinerary = null;
      return advance(s);
    }
    if (/^(?:one[- ]way|round[- ]trip|return trip)$/i.test(raw) && s.trip?.destination) {
      s.trip.roundTrip = !/^one/i.test(raw);
      s.trip.itinerary = null;
      return advance(s);
    }
    if (lower === "update budget" && s.trip?.destination) {
      s.trip.budget = undefined;
      s.trip.itinerary = null;
      s.step = "budget";
      return {
        reply: "💰 Sure — what's your new budget?\n\nExamples:\n₹15000\n₹20000\n₹30000",
      };
    }
    if (lower === "change plan" && s.trip?.destination) {
      s.trip.destination = "";
      s.step = "destination";
      return { reply: "📍 No problem — where would you like to go instead?" };
    }
    if (/\b(?:find|show|recommend|search)\b.*\b(?:hotels?|stays?|accommodations?|parking|car parks?)\b.*\b(?:near|at|in)\s+(?:the |my |our )?destination\b/i.test(raw) && s.trip?.destination) {
      const kind = /\b(?:parking|car parks?)\b/i.test(raw) ? "nearby_parking" : "nearby_hotel";
      const found = await runNearbySearch(kind, `nearby ${kind === "nearby_hotel" ? "hotels" : "parking"}`, null, null,
        s.trip.destination, s.trip.destination);
      Ctx.updateNearbySearchContext(s, { intent: kind, results: found.data, placeType: found.placeType, radius: found.radiusUsed });
      return { type: "places", data: found.data, placeType: kind === "nearby_hotel" ? "hotel" : "parking",
        rangeLabel: found.rangeLabel, reprompt: `Results near ${s.trip.destination}. Check current availability and details with the provider.` };
    }
    if (/\b(?:show|list|find|open)\b.*\b(?:saved|previous|my)\b.*\b(?:trips?|itineraries|plans?)\b|\bmy saved trips\b/i.test(raw)) {
      const trips = await Trip.find({ userId }).sort({ updatedAt: -1 }).limit(20).select("name destination travellers updatedAt").lean();
      return { type: "savedTrips", trips: trips.map((trip) => ({ id: String(trip._id), name: trip.name || trip.destination,
        destination: trip.destination, travellers: trip.travellers, updatedAt: trip.updatedAt })),
      reply: trips.length ? `You have ${trips.length} recent saved trip${trips.length === 1 ? "" : "s"}.` : "You have no saved trips yet." };
    }
    if (lower === "confirm trip" && s.step === "summary") {
      const payload = await C.Planner.buildItinerary(s.trip);
      s.step = "completed";
      // Provider links and prices expire. Keep only the plan in saved history.
      s.trip.itinerary = { ...payload, pricing: undefined };
      return payload;
    }
    if (/^(?:where is day\s*1|show (?:the )?(?:full|complete) itinerary|show (?:my|the) itinerary)\??$/i.test(raw) && s.trip?.destination) {
      if (s.trip.itinerary?.type === "itinerary" && s.trip.itinerary.data?.length) return s.trip.itinerary;
      if (s.trip.days && s.trip.travellers && s.trip.transport &&
          s.trip.transportDetails?.type === s.trip.transport && s.trip.hotelType) {
        return continueItinerary(s);
      }
      return { reply: "I need the remaining trip details before I can build a complete day-by-day itinerary. Your earlier choices are saved in this conversation." };
    }
    const priceRequest = /\b(?:show|check|compare|current|live|refresh|ticket|train|bus|flight|room|hotel)\b.*\b(?:prices?|fares?|rates?|availability)\b|^(?:prices?|fares?|refresh quotes?)\??$/i.test(raw);
    const budgetRequest = /^(?:(?:what(?:'s| is)?|show|tell me)\s+)?(?:the |my |our )?(?:total |updated |current )?(?:budget(?: now| total| breakdown)?|(?:trip )?cost)\??$/i.test(raw);
    const cheaper = TripInput.wantsCheaperTrip(raw);
    if (s.trip?.destination && (priceRequest || cheaper || (budgetRequest && !["budget", "hotel"].includes(s.step)))) {
      if (!s.trip.days || !s.trip.travellers || !s.trip.transport || s.trip.transportDetails?.type !== s.trip.transport || !s.trip.hotelType) {
        return { reply: "Please complete your trip details to check for offers." + repromptFor(s.step, s.trip), plannerStep: s.step };
      }
      if (!TripInput.tripDates(s.trip.startDate, s.trip.days)) {
        s.step = "dates";
        return { reply: C.QUESTION.dates, plannerStep: s.step };
      }
      const response = await C.Planner.buildSummaryWithPricing(s.trip);
      if (s.step !== "summary") {
        s.step = "summary";
      }
      if (cheaper) {
        response.reply = response.summary.pricing.selectedQuotes.length
          ? "I’ve selected the lowest available offers for your choices. Change transport, stay or dates to search again."
          : "I can’t verify a cheaper option for this trip. Change dates, transport or destination to search again.";
      }
      return response;
    }
    if (/^(hotels?|accommodation suggestions?)$/i.test(raw) && s.trip?.destination && s.trip?.days && s.trip?.transport) {
      const { summary } = await C.Planner.buildSummaryWithPricing(s.trip);
      return { quotedText: Boolean(summary.pricing?.selectedQuotes?.some(q => q.category === "accommodation")), reply: TripInput.hotelGuidance(s.trip, summary.pricing) + (s.step === "hotel" ? repromptFor(s.step, s.trip) : ""), plannerStep: s.step === "hotel" ? "hotel" : undefined };
    }
    const modeChange = raw.match(/\b(?:change|switch|take|use)\b.*\b(?:transport|transportation|travel|mode|to)\b.*\b(train|bus|car|flight)\b/i);
    if (modeChange && s.trip?.destination) {
      s.trip.transport = modeChange[1].toLowerCase();
      s.trip.transportDetails = {};
      s.trip.itinerary = null;
      s.step = { train: "train_class", bus: "bus_type", car: "car_fuel", flight: "flight_class" }[s.trip.transport];
      const menu = s.step === "train_class" ? C.Train.trainClassMenu(s.trip.distanceKm)
        : s.step === "bus_type" ? C.T.busMenu(s.trip.distanceKm)
          : s.step === "flight_class" ? C.T.flightMenu(s.trip.distanceKm) : C.QUESTION.car_fuel;
      return { reply: `Switched to ${s.trip.transport}. Choose the details for your new search.\n\n${menu}` };
    }
    if (/\badd (a |one )?temple (visit|stop)?\b/i.test(raw) && s.trip?.destination) {
      const found = await runNearbySearch("nearby_temple", raw, null, null, s.trip.destination, s.trip.destination);
      const candidate = found.data?.find((place) => place.placeId && Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)));
      if (!candidate) return { reply: `I could not verify a temple near ${s.trip.destination}. Search a specific temple name or try another city.` };
      const selected = Array.isArray(s.trip.selectedPlaces) ? s.trip.selectedPlaces : [];
      if (selected.length >= 12) return { reply: "This plan already has 12 selected stops. Remove one before adding another." };
      if (!selected.some((place) => place.placeId === candidate.placeId)) selected.push(candidate);
      s.trip.selectedPlaces = selected;
      s.trip.itinerary = null;
      return { type: "places", data: [candidate], placeType: "temple", reprompt: `Added ${candidate.name} to the ${s.trip.destination} plan. Check its identity and opening hours before visiting.` };
    }
    if (/\b(save|store)\b.*\b(trip|itinerary|plan)\b/i.test(raw) && s.trip?.destination) {
      if (!s.trip.days || !s.trip.travellers || !s.trip.transport || s.trip.transportDetails?.type !== s.trip.transport || !s.trip.hotelType) {
        return { reply: "Complete the trip duration, travellers, transport and accommodation choices before saving." };
      }
      const payload = s.trip.itinerary?.type === "itinerary" && !s.trip.itinerary.costs
        ? s.trip.itinerary
        : await C.Planner.buildItinerary(s.trip);
      if (payload.type !== "itinerary" || !payload.data?.some((day) => day.schedule.length)) {
        return { reply: "I could not generate a usable itinerary to save. Review the budget and destination first.", planStatus: payload.type };
      }
      requestSignal()?.throwIfAborted();
      const saved = await saveTripOnce(userId, requestId, { userId, name: `${s.trip.destination} trip`, destination: s.trip.destination,
        places: payload.data.flatMap((day) => day.schedule.map((stop) => stop.place)), travellers: s.trip.travellers,
        startDate: s.trip.startDate, endDate: s.trip.endDate, date: s.trip.startDate,
        itinerary: { ...payload, pricing: undefined }, budget: s.trip.budget == null ? null : String(s.trip.budget), source: "chat" });
      s.trip.itinerary = { ...payload, pricing: undefined };
      s.step = "completed";
      return { reply: `Saved your ${s.trip.destination} trip with ${payload.data.reduce((n, day) => n + day.schedule.length, 0)} scheduled stops.`, tripId: saved.id, itinerary: payload };
    }
    if (lower.startsWith("edit ") && s.trip?.destination) {
      const field = lower.replace("edit ", "").trim();
      const map = {
        budget:      ["budget",      undefined],
        destination: ["destination", ""],
        travellers:  ["travellers",  null],
        days:        ["days",        null],
        dates:       ["startDate",   null],
        hotel:       ["hotelType",   ""],
      };
      if (field === "transport") {
        s.trip.transport = "";
        s.trip.transportDetails = {};
        s.trip.itinerary = null;
        s.step = "transport";
        return { reply: C.QUESTION.transport };
      }
      if (map[field]) {
        const [key, blank] = map[field];
        s.trip[key] = blank;
        s.trip.itinerary = null;
        if (field === "dates") {
          s.trip.endDate = null;
          s.trip.skipDates = false;
        }
        s.step = field === "hotel" ? "hotel" : field;
        return { reply: C.QUESTION[s.step] };
      }
    }

    const inFlow = C.isTripActive(s);
    const intent = C.detectIntent(raw);

    if (!inFlow && s.step && C.ACTIVE.has(s.step)) {
      s.step = null;

    }

    if (!inFlow) {

      if (intent === "trip") {
        const { trip, slots } = await startNewTrip(raw, lat, lng, city);
        s.trip = trip;
        s.activeCity = trip.destination || city || null;
        const ack = slots.destination
          ? `Great choice — **${slots.destination}** is a wonderful pick! Let's sort out the details.\n\n`
          : "Let's plan your trip ✈️\n\n";
        return advance(s, ack);
      }

      if (intent === "greeting") {
        const reply = pickGreeting();
        await Ctx.updateSessionContext(s, raw, reply, {
          intent: "greeting", city: city || null, extractTopic: false,
        });
        return { reply };
      }

      if (intent === "weather") {

        const result = await C.fetchWeather(lat, lng, city || s.activeCity);
        await Ctx.updateSessionContext(s, raw, result.reply, {
          intent:       "weather",
          city:         city || null,
          extractTopic: false,
        });
        return { reply: result.reply };
      }

      if (intent.startsWith("nearby_")) {
        const { data, placeType, placeCity, radiusUsed, rangeLabel, needsLocation } =
          await runNearbySearch(intent, raw, lat, lng, city, s.activeCity);
        if (needsLocation) return { reply: "To find places near you, allow location access or tell me your city. I have not used your selected city as your current location." };

        if (placeCity && placeCity !== city) s.activeCity = placeCity;
        Ctx.updateNearbySearchContext(s, {
          intent, results: data, radius: radiusUsed, placeType,
        });
        return { type: "places", data, placeType, rangeLabel };
      }

      if (intent.startsWith("guide_")) {
        const topic = intent.replace("guide_", "");
        const placeCity = C.extractPlaceFromQuery(raw) || s.trip?.destination || s.conversationCity || city || s.activeCity;

        const reply = await C.askTravelGuide(topic, raw, placeCity, s);

        await Ctx.updateSessionContext(s, raw, reply, {
          intent:       intent,
          city:         placeCity || null,
          extractTopic: false,
        });
        if (placeCity && placeCity !== city) s.activeCity = placeCity;
        return {
          reply,
        };
      }

      const placeOverride = Ctx.detectPlaceMentionOverride(s, raw);
      if (placeOverride) {
        Ctx.updateEntityContext(s, {
          place: placeOverride.name,
          placeId: placeOverride.placeId,
        });
      }

      if (Ctx.isEntityFollowUp(s, raw)) {

        const reply = await Ctx.answerAboutActivePlace(s, raw);
        await Ctx.updateSessionContext(s, raw, reply, {
          intent:       "entity_followup",
          city:         city || null,
          extractTopic: false,
        });
        return { reply };
      }

      const reply = await Ctx.askAIWithContext(
        s,
        raw,
        city || s.activeCity
      );

      await Ctx.updateSessionContext(s, raw, reply, {
        intent:       "general",
        city:         city || null,
        extractTopic: false,
      });
      return { reply };
    }

    if (!C.looksLikeStepAnswer(s.step, raw)) {
      const offTopicIntent = C.detectIntent(raw);

      if (s.step === "destination" && TripInput.wantsDestinationHelp(raw)) {
        s.trip.suggestedDestination = TripInput.suggestedDestination(s.trip);
        return { reply: TripInput.destinationGuidance(s.trip), plannerStep: s.step };
      }

      if (s.step === "destination" && /^budget breakdown$/i.test(raw.trim())) {
        return { reply: TripInput.budgetGuidance(s.trip), plannerStep: s.step };
      }

      if (offTopicIntent === "greeting") {
        const reply = pickGreeting();
        await Ctx.updateSessionContext(s, raw, reply, {
          intent: "greeting", city: city || null, extractTopic: false,
        });
        return { reply };
      }

      /* ── FIX (root cause of both screenshots): an explicit new
         trip request arriving while a trip is ALREADY active — most
         often because a previous attempt got abandoned partway
         through a menu step (train_class/bus_type/flight_class) —
         previously had no handler here at all, so it fell straight
         into the generic-AI catch-all at the bottom, which happily
         improvised a full itinerary from scratch. This restarts the
         planner cleanly instead, using the same slot-extraction path
         a first-time "plan a trip" uses. ── */
      if (offTopicIntent === "trip") {

        const { trip, slots } = await startNewTrip(raw, lat, lng, city);
        s.trip = trip;
        s.activeCity = trip.destination || city || null;
        const ack = slots.destination
          ? `No problem — let's start fresh with a trip to **${slots.destination}**! 🧳\n\n`
          : "Sure, let's start planning a new trip ✈️\n\n";
        return advance(s, ack);
      }

      if (offTopicIntent === "weather") {
        const result = await C.fetchWeather(lat, lng, city || s.activeCity);
        await Ctx.updateSessionContext(s, raw, result.reply, {
          intent: "weather", city: city || null, extractTopic: false,
        });
        return { reply: result.reply };
      }

      if (offTopicIntent.startsWith("nearby_")) {
        const { data, placeType, placeCity, radiusUsed, rangeLabel, needsLocation } =
          await runNearbySearch(offTopicIntent, raw, lat, lng, city, s.activeCity);
        if (needsLocation) return { reply: "To find places near you, allow location access or tell me your city. I have not used your selected city as your current location." };

        if (placeCity && placeCity !== city) s.activeCity = placeCity;
        Ctx.updateNearbySearchContext(s, {
          intent: offTopicIntent, results: data, radius: radiusUsed, placeType,
        });
        return {
          type: "places",
          data,
          placeType,
          rangeLabel,
        };
      }

      if (offTopicIntent.startsWith("guide_")) {
        const topic = offTopicIntent.replace("guide_", "");
        const placeCity = C.extractPlaceFromQuery(raw) || s.trip?.destination || s.conversationCity || city || s.activeCity;
        const reply = await C.askTravelGuide(topic, raw, placeCity, s);
        await Ctx.updateSessionContext(s, raw, reply, {
          intent: offTopicIntent, city: placeCity || null, extractTopic: false,
        });
        return {
          reply,
        };
      }

      const answer   = await Ctx.askAIWithContext(s, raw, city || s.activeCity);
      await Ctx.updateSessionContext(s, raw, answer, { extractTopic: false });
      return { reply: answer };
    }

    if (s.step === "source") {
      const source =
        ["current", "use current", "📍"].some((x) => lower.includes(x)) && city
          ? city
          : C.clean(raw);
      if (TripInput.isBroadOrigin(source)) {
        s.trip.sourceRegion = source;
        return { reply: `${source} is a region. Which **city or town** are you starting from? I need that to check routes and available fares.`, plannerStep: "source" };
      }
      s.trip.source = source;
      return advance(s, "Got it 👍\n\n");
    }

    if (s.step === "travellers") {
      const n = parseInt(raw);
      if (!n || n < 1 || n > 50 || !/^\d+(?:\s*(?:people|adults?|travellers?|travelers?))?$/i.test(raw))
        return { reply: "Please enter 1–50 travellers." };
      s.trip.travellers = n;
      return advance(s, "Perfect.\n\n");
    }

    if (s.step === "days") {
      const d = TripInput.parseDays(raw);
      if (!d)
        return { reply: "Please enter 1–14 days, for example '7 days' or '1 week'.", plannerStep: "days" };
      s.trip.days = d;
      if (s.trip.startDate) {
        const dates = TripInput.tripDates(s.trip.startDate, d);
        Object.assign(s.trip, dates || { startDate: null, endDate: null });
      }
      return advance(s);
    }

    if (s.step === "dates") {
      const skipDates = lower === "skip";
      const dates = skipDates ? { startDate: null, endDate: null } : TripInput.tripDates(raw, s.trip.days);
      if (!dates) return { reply: "Enter a valid start date today or later in YYYY-MM-DD format, or type 'skip'.", plannerStep: "dates" };
      Object.assign(s.trip, dates, { skipDates, itinerary: null });
      return advance(s);
    }

    if (s.step === "budget") {
      if (lower === "skip") {
        s.trip.budget = null;
      } else {
        const match = lower.replace(/,/g, "").match(/^(?:₹|inr|rs\.?)?\s*(\d+)\s*(k)?$/);
        const b = match ? Number(match[1]) * (match[2] ? 1000 : 1) : NaN;
        if (!Number.isSafeInteger(b) || b < 1)
          return {
            reply: "❌ Please enter a valid budget (e.g. ₹5000) or type 'skip'.",
          };
        s.trip.budget = b;
      }
      const prefix = s.trip.budget
        ? `✅ Budget set to **₹${s.trip.budget.toLocaleString("en-IN")}**\n\n`
        : "";
      return advance(s, prefix);
    }

    if (s.step === "destination") {
      if (TripInput.wantsDestinationHelp(raw)) {
        s.trip.suggestedDestination = TripInput.suggestedDestination(s.trip);
        return { reply: TripInput.destinationGuidance(s.trip), plannerStep: s.step };
      }
      if (/^(no|not that|another option)$/i.test(raw.trim())) {
        return { reply: "Okay. Tell me a destination or the kind of place you prefer, and I'll keep your trip details.", plannerStep: s.step };
      }
      if (/^(yes|sure|that one|sounds good)$/i.test(raw.trim()) && !s.trip.suggestedDestination) {
        return { reply: "Which destination do you mean? Please name a city or place so I can check the route.", plannerStep: s.step };
      }
      s.trip.destination = /^(yes|sure|that one|sounds good)$/i.test(raw.trim())
        ? s.trip.suggestedDestination
        : C.clean(raw);
      delete s.trip.suggestedDestination;
      s.trip.distanceKm = null;
      s.trip.travelTime = null;
      s.trip.selectedPlaces = [];
      if (s.trip.transport) await C.ensureRoute(s.trip);
      s.activeCity = s.trip.destination;
      s.trip.itinerary = null;
      return advance(s, `Lovely — **${s.trip.destination}** it is.\n\n`);
    }

    if (s.step === "transport") {
      const tMap = { "1": "train", "2": "car", "3": "bus", "4": "flight" };
      const t =
        tMap[raw] || ["train", "car", "bus", "flight"].find((x) => lower.includes(x));
      if (!t)
        return { reply: "❌ Reply 1 (Train) · 2 (Car) · 3 (Bus) · 4 (Flight)" };
      s.trip.transport = t;
      const route = await C.ensureRoute(s.trip);
      if (t === "train") {
        s.step = "train_class";
        return { reply: C.Train.trainClassMenu(route.km) };
      }
      if (t === "bus") {
        s.step = "bus_type";
        return { reply: C.T.busMenu(route.km) };
      }
      if (t === "flight") {
        s.step = "flight_class";
        return { reply: C.T.flightMenu(route.km) };
      }
      if (t === "car") {
        s.step = "car_fuel";
        return { reply: C.QUESTION.car_fuel };
      }
    }

    if (s.step === "train_class") {
      const details = C.Train.trainSelection(raw);
      if (!details) return { reply: C.Train.trainClassMenu(), plannerStep: s.step };
      return finalizeTransport(s, details);
    }

    if (s.step === "bus_type" || s.step === "flight_class") {
      const isBus = s.step === "bus_type";
      const options = isBus ? C.T.BUS_TYPES : C.T.FLIGHT_CLASSES;
      const option = options.find((name, index) => String(index + 1) === raw || name.toLowerCase() === lower);
      if (!option) return { reply: isBus ? C.T.busMenu() : C.T.flightMenu(), plannerStep: s.step };
      return finalizeTransport(s, { type: isBus ? "bus" : "flight", option });
    }

    if (s.step === "car_fuel") {
      const fMap = { "1": "petrol", "2": "diesel", "3": "cng", "4": "ev" };
      const f =
        fMap[raw] || ["petrol", "diesel", "cng", "ev"].find((x) => lower.includes(x));
      if (!f)
        return {
          reply: "❌ Reply 1 (Petrol) · 2 (Diesel) · 3 (CNG) · 4 (EV)",
        };
      s.trip.carFuelType = f;
      return finalizeTransport(s, { type: "car", option: f.toUpperCase() });
    }

    // Older sessions may still be on this retired step.
    if (s.step === "car_mileage") {
      return finalizeTransport(s, { type: "car", option: s.trip.carFuelType?.toUpperCase() || "Car" });
    }

    if (s.step === "hotel") {
      let h;
      if (["no", "skip", "no hotel", "none"].includes(lower)) {
        h = "none";
      } else {
        h = ["budget", "standard", "luxury"].find((type, index) => type === lower || String(index + 1) === raw);
      }
      if (!h)
        return {
          reply: "❌ Reply 1 (Budget) · 2 (Standard) · 3 (Luxury), or 'no'.",
        };
      s.trip.hotelType = h;
      return advance(s);
    }

    if (s.step === "summary") {
      return {
        reply:
          "Tap **Confirm** to generate your itinerary, or an Edit button to change a detail.",
      };
    }

    const fallbackReply = await C.askAI(raw, city);
    return { reply: fallbackReply };

}

const activeRequests = new Set();
router.post("/", requireAuth, providerRateLimit("chat", 30), chatRequestContext, async (req, res) => {
  const output = chatTransport(req, res);
  const userId = req.user?.id;
  const { message, lat, lng, city, requestId, replaceTurnId } = req.body || {};
  if (!userId) return output.error(401, "Authentication required.");
  if (typeof message !== "string" || !message.trim() || message.length > 2000) {
    return output.error(400, "Enter a message of 1–2000 characters.");
  }
  if (city != null && (typeof city !== "string" || city.length > 160)) return output.error(400, "Invalid city.");
  for (const [value, limit] of [[lat, 90], [lng, 180]]) {
    if (value != null && (!["string","number"].includes(typeof value) || !Number.isFinite(Number(value)) || Math.abs(value) > limit)) {
      return output.error(400, "Invalid coordinates.");
    }
  }
  const key = requestId && typeof requestId === "string" && requestId.length <= 100 ? userId + ":" + requestId : null;
  if (key && activeRequests.has(key)) return output.error(409, "This message is still being processed.");
  if (key) activeRequests.add(key);
  try {
    const s = await loadSession(userId);
    const original = message.trim();
    const turn = Turns.beginTurn(s, req.body, original);
    if (turn.replay) return output.send(turn.replay);
    const input = budgetDiscoveryForChat(s, original) || Language.prepareTurn(s, original);
    setChatLanguage(s.language || "en");
    if (replaceTurnId && /\b(save|store)\b.*\b(trip|itinerary|plan)\b/i.test(input.raw)) {
      return output.error(409, "Send a new message to save a trip. Editing cannot repeat a save.");
    }
    const payload = !input.advance && !input.reply && isHeritageQuestion(original,s)
      ? await guideAnswer(s,original)
      : input.reply ? { reply: input.reply, localized: true, plannerStep: s.step }
      : input.continuePlan ? await continueItinerary(s)
      : input.advance ? await advance(s, input.prefix)
      : await answer(s, input.raw, { userId, lat, lng, city, requestId });
    requestSignal()?.throwIfAborted();
    const body = Language.localizeResponse(s, original, payload);
    delete body.localized;
    body.followUps = makeSuggestions({ query: input.raw, session: s, response: body });
    const content = historyText(body);
    if (!content) return output.error(502, "No response received. Please try again.");
    body.turnId = Turns.finishTurn(s, turn, body, content);
    delete body.quotedText;
    await saveSession(s);
    return output.send({ ...body, revision: s.revision });
  } catch (err) {
    if (res.destroyed || res.writableEnded) return;
    if (err.chatStatus) return output.error(err.chatStatus, err.message);
    if (err.status === 429) return output.error(429, "The assistant is busy. Please try again shortly.");
    if (err.name === "VersionError" || err.code === 11000) return output.error(409, "Conversation changed. Reopen it and retry.");
    console.error("[chat] response failed", err.name, err.status || "unavailable");
    return output.error(503, "The response was interrupted. Please try again.");
  } finally {
    if (key) activeRequests.delete(key);
  }
});

router.post("/feedback", requireAuth, async (req, res) => {
  const { turnId, feedback } = req.body || {};
  if (typeof turnId !== "string" || !turnId || turnId.length > 100 || !["up","down"].includes(feedback)) {
    return res.status(400).json({ error: "Invalid feedback." });
  }
  const result = await ChatSession.updateOne(
    { userId: req.user.id, transcript: { $elemMatch: { turnId, role: "assistant" } } },
    { $set: { "transcript.$.feedback": feedback }, $inc: { __v: 1 } }
  );
  if (!result.matchedCount) return res.status(404).json({ error: "Message not found." });
  return res.json({ feedback });
});

router.post("/reset", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "Authentication required." });
    const s = await loadSession(userId);

    if (req.body?.revision != null && req.body.revision !== (s.revision || 0)) {
      return res.status(409).json({ error: "Conversation changed. Refresh and retry." });
    }
    // Preserve the current thread before beginning a fresh one.
    await archiveSession(s);

    Ctx.clearHistory(s);

    s.step = null;
    s.language = "en";
    s.archiveId = undefined;
    s.archiveTitle = undefined;
    s.trip = {};
    s.lastNearbyResults = [];
    s.lastNearbyIntent = null;
    s.lastSearchRadius = null;
    s.lastGuideTopic = null;

    await saveSession(s);
    return res.json({ success: true, revision: s.revision });
  } catch (err) {
    console.error("[chat reset]", err.name);
    if (err?.name === "VersionError") return res.status(409).json({ error: "Conversation changed. Refresh and retry." });
    return res.status(500).json({ error: "Couldn't start a new chat. Please try again." });
  }
});

router.get("/conversations", requireAuth, async (req, res) => {
  try {
    const active = await ChatSession.findOne({ userId: req.user.id }).select("archiveId").lean();
    const conversations = await ChatConversation.find({ userId: req.user.id,
      ...(active?.archiveId ? { _id: { $ne: active.archiveId } } : {}) })
      .sort({ updatedAt: -1 }).limit(50).select("title updatedAt").lean();
    return res.json({ conversations: conversations.map((item) => ({
      id: String(item._id), title: item.title, updatedAt: item.updatedAt,
    })) });
  } catch {
    return res.status(500).json({ error: "Could not load conversations." });
  }
});

router.get("/conversations/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid conversation." });
  const conversation = await ChatConversation.findOne({ _id: req.params.id, userId: req.user.id }).lean();
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  return res.json({ id: String(conversation._id), title: conversation.title,
    history: Turns.publicHistory(conversation.snapshot?.history || []) });
});

router.patch("/conversations/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid conversation." });
  const title = typeof req.body?.title === "string" ? req.body.title.trim().replace(/\s+/g, " ") : "";
  if (!title || title.length > 80) return res.status(400).json({ error: "Title must be 1–80 characters." });
  const conversation = await ChatConversation.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id }, { $set: { title } }, { new: true }
  );
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  return res.json({ id: String(conversation._id), title: conversation.title });
});

router.delete("/conversations/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid conversation." });
  if (await ChatSession.exists({ userId: req.user.id, archiveId: req.params.id })) {
    return res.status(409).json({ error: "Start a new chat before deleting the active conversation." });
  }
  const deleted = await ChatConversation.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!deleted) return res.status(404).json({ error: "Conversation not found." });
  return res.json({ deleted: true });
});

router.post("/conversations/:id/resume", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid conversation." });
    const conversation = await ChatConversation.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    const session = await loadSession(req.user.id);
    if (req.body?.revision != null && req.body.revision !== (session.revision || 0)) {
      return res.status(409).json({ error: "Conversation changed. Refresh and retry." });
    }
    if (String(session.archiveId) !== req.params.id) {
      await archiveSession(session);
      restoreSession(session, conversation.snapshot);
      session.archiveId = conversation._id;
      session.archiveTitle = conversation.title;
    }
    await saveSession(session);
    return res.json({ history: Turns.publicHistory(Turns.entries(session)), revision: session.revision, step: session.step, title: conversation.title });
  } catch (error) {
    if (error.name === "VersionError") return res.status(409).json({ error: "Conversation changed. Refresh and retry." });
    return res.status(500).json({ error: "Could not resume conversation." });
  }
});

module.exports = router;
