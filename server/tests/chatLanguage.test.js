"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { prepareTurn, localizeResponse } = require("../services/ChatLanguageService");
const { makeSuggestions } = require("../services/ChatSuggestionService");

test("accepting the proposed four-day Araku Valley itinerary keeps the original trip details", () => {
  for (const [message, language] of [
    ["ok then continue with that","en"],
    ["ठीक है, उसी योजना के साथ आगे बढ़ो","hi"],
    ["సరే, అదే ప్రణాళికతో కొనసాగించండి","te"],
  ]) {
    const session={step:"destination",trip:{source:"Visakhapatnam",days:4,travellers:2,budget:6000,suggestedDestination:"Araku Valley"}};
    assert.equal(prepareTurn(session,message).continuePlan,true);
    assert.equal(session.language,language);
    assert.equal(session.trip.destination,"Araku Valley");
    assert.equal(session.trip.source,"Visakhapatnam");
    assert.equal(session.trip.days,4);
    assert.equal(session.trip.travellers,2);
    assert.equal(session.trip.budget,6000);
  }
});

test("older conversations recover a single explicit proposal and keep the accepted duration", () => {
  const session={step:"days",trip:{source:"Visakhapatnam"},transcript:[
    {role:"assistant",content:"I recommend a **four-day trip to Araku Valley**."},
  ]};
  assert.equal(prepareTurn(session,"ok then continue with that").continuePlan,true);
  assert.equal(session.trip.days,4);
  assert.equal(session.trip.destination,"Araku Valley");
});

test("adding one more day extends the accepted itinerary and recalculates its end date", () => {
  const session={step:"completed",trip:{source:"Visakhapatnam",destination:"Araku Valley",days:4,
    startDate:"2032-03-10",endDate:"2032-03-13",budget:6000}};
  prepareTurn(session,"Add one more day.");
  assert.deepEqual([session.trip.days,session.trip.endDate,session.trip.budget],[5,"2032-03-14",6000]);
});

const plan = "Plan a seven-day trip from Kochi to Alappuzha for two people under ₹10,000";
const itinerary = () => ({
  step: "completed",
  trip: {
    source: "Kochi", destination: "Alappuzha", days: 7, travellers: 2, budget: 10000,
    transport: "train", transportDetails: { type: "train", klass: "Sleeper", trainNumber: "12623" },
    hotelType: "budget", startDate: "2032-03-10", endDate: "2032-03-16",
    distanceKm: 54, selectedPlaces: [{ name: "Beach" }], itinerary: { type: "itinerary" },
  },
});

test("one-shot trip plans in three languages retain both anchors, party size, duration and explicit INR cap", () => {
  const examples = [
    [plan, "en", "Kochi", "Alappuzha"],
    ["कोच्चि से अलप्पुझा तक सात दिन की यात्रा प्लान करो, दो लोग, बजट ₹१०,०००", "hi", "कोच्चि", "अलप्पुझा"],
    ["కొచ్చి నుంచి అలప్పుజ వరకు ఇద్దరు ౭ రోజులు ట్రిప్ ప్లాన్ చేయండి, బడ్జెట్ ₹౧౦,౦౦౦", "te", "కొచ్చి", "అలప్పుజ"],
    ["Plan a trip to Alappuzha from Kochi for 2 people, 1 week with a budget of Rs. 10000", "en", "Kochi", "Alappuzha"],
  ];
  for (const [message, language, source, destination] of examples) {
    const s = {};
    assert.equal(prepareTurn(s, message).advance, true);
    const t = s.trip;
    assert.deepEqual([s.language, t.source, t.destination, t.travellers, t.days, t.budget], [language, source, destination, 2, 7, 10000]);
    assert.equal(t.transport, undefined);
    assert.equal(t.hotelType, undefined);
  }
});

test("Hindi, Telugu and mixed follow-ups preserve previous choices and re-evaluate dates", () => {
  const s = itinerary();
  for (const message of ["बजट ₹६,००० कर दो", "మూడు రోజులకు మార్చండి", "ముగ్గురు", "vegetarian meals and relaxed pace"]) {
    assert.equal(prepareTurn(s, message).advance, true);
  }
  assert.equal(s.language, "te");
  assert.deepEqual(s.trip, {
    ...itinerary().trip,
    days: 3, travellers: 3, budget: 6000, endDate: "2032-03-12", skipDates: false, itinerary: null,
    preferences: { diet: "vegetarian", pace: "relaxed" },
  });
  prepareTurn(s, "budget 8k kar do");
  assert.equal(s.language, "hi");
  assert.equal(s.trip.budget, 8000);
  prepareTurn(s, "Change dates to 2032-04-29");
  assert.equal(s.trip.endDate, "2032-05-01");
  assert.match(prepareTurn(s, "Reply in English").reply, /English/);
  assert.equal(s.language, "en");
  prepareTurn(s, "Make it ₹6,000");
  prepareTurn(s, "change it to three days");
  assert.equal(s.trip.budget, 6000);
  assert.equal(s.trip.days, 3);
});

test("changing destination clears route-specific inventory and card references without discarding preferences", () => {
  const s = { ...itinerary(), activePlace: "Beach", lastNearbyResults: [{ placeId: "old" }] };
  prepareTurn(s, "change destination to Hampi");
  assert.equal(s.trip.destination, "Hampi");
  assert.equal(s.trip.distanceKm, null);
  assert.deepEqual(s.trip.transportDetails, { type: "train", klass: "Sleeper" });
  assert.deepEqual(s.trip.selectedPlaces, []);
  assert.deepEqual(s.lastNearbyResults, []);
  assert.equal(s.activePlace, null);
  prepareTurn(s, "Change destination to Madurai and switch to flight");
  assert.equal(s.trip.destination, "Madurai");
  assert.equal(s.trip.transport, "flight");
  assert.deepEqual(s.trip.transportDetails, {});
  assert.equal(s.trip.hotelType, "budget");
  assert.equal(s.trip.budget, 10000);
});

test("unrelated costs, mixed currencies, invalid dates or ambiguous counts do not rewrite trip constraints", () => {
  for (const query of ["a room costs ₹6000", "Can I fly for ₹5000?", "budget USD 100", "Don't change budget to ₹6000", "Make it two", "Change it to 15 days", "Set dates to 2031-02-29", "Make it 0 people", "Compare train and flight"]) {
    const s = itinerary();
    assert.equal(prepareTurn(s, query).advance, undefined, query);
    assert.deepEqual(s.trip, itinerary().trip, query);
  }
});

test("localized prompts and follow-ups round-trip through the route with pricing unchanged", () => {
  const s = itinerary();
  prepareTurn(s, "బడ్జెట్ ₹6000 కి మార్చండి");
  const pricing = Object.freeze({ missing: ["transport"], completeTotal: null, selectedQuotes: [] });
  const response = localizeResponse(s, "", { type: "tripSummary", summary: { pricing } });
  assert.equal(response.summary.pricing, pricing);
  assert.match(response.reply, /ధృవీకరించలేదు/);
  const actions = makeSuggestions({ session: s, query: "బడ్జెట్", response });
  assert.ok(actions.length);
  assert.ok(actions.every(item => /[\u0c00-\u0c7f]/.test(item.label)));
  assert.deepEqual(actions.map(item => prepareTurn(s, item.prompt).raw), ["make this trip cheaper", "find hotels near my destination", "edit transport"]);
  assert.match(localizeResponse(s, "", { plannerStep: "train_class", reply: "🚆 Choose your preferred class." }).reply, /రైలు/);
  assert.equal(localizeResponse(s, "", { reply: "Provider result", research: {} }).reply, "Provider result");
});

test("a second-place reference only uses the previous provider result set and clears on new trip", () => {
  const s = { lastNearbyIntent: "nearby_hotel", lastNearbyResults: [{ name: "First" }, { name: "Second", placeId: "p2", address: "Beach Road" }] };
  const response = { type: "places", data: s.lastNearbyResults };
  const result = prepareTurn(s, "दूसरा विकल्प");
  assert.match(result.reply, /Beach Road/);
  assert.equal(s.activePlaceId, "p2");
  assert.equal(s.activePlaceType, "hotel");
  assert.deepEqual(makeSuggestions({ session: s, query: "nearby hotels", response }), []);
  prepareTurn(s, plan);
  assert.doesNotMatch(prepareTurn(s, "the second option").reply, /Beach Road/);
});

test("authenticated chat handler stores original multilingual input and preserves the real quote boundary", async t => {
  process.env.GROQ_API_KEY = "offline-test";
  delete process.env.GOOGLE_API_KEY;
  const Session = require("../models/ChatSession");
  const router = require("../routes/chat");
  const s = new Session({ userId: "language-test" });
  t.mock.method(Session, "findOne", async () => s);
  t.mock.method(s, "save", async () => s);
  const handler = router.stack.find(layer => layer.route?.path === "/" && layer.route.methods.post).route.stack.at(-1).handle;
  async function send(message) {
    return handler({ user: { id: "language-test" }, body: { message } }, {
      json(value) { return value; }, status(code) { assert.fail("Unexpected status " + code); },
    });
  }
  assert.equal((await send(plan)).plannerStep, "transport");
  assert.match((await send("बजट ₹६,००० कर दो")).reply, /₹6,000/);
  assert.match((await send("మూడు రోజులకు మార్చండి")).reply, /3 రోజులు/);
  for (const message of ["switch to train", "SL", "budget"]) await send(message);
  const result = await send("2032-03-10");
  assert.equal(result.summary.pricing.completeTotal, null);
  assert.equal(result.summary.pricing.budgetStatus, "incomplete");
  assert.equal(result.summary.budget, 6000);
  assert.equal(result.summary.days, 3);
  assert.equal(result.summary.travellers, 2);
  assert.equal(result.summary.endDate, "2032-03-12");
  assert.equal(result.summary.transportDetails.klass, "Sleeper");
  assert.equal(result.language, "te");
  assert.equal(s.transcript[2].content, "बजट ₹६,००० कर दो");
});

test("accepting Araku Valley returns four days even during a Places outage", async t => {
  const Session = require("../models/ChatSession");
  const router = require("../routes/chat");
  const session = new Session({userId:"accept-test",step:"days",trip:{source:"Visakhapatnam",travellers:2,budget:6000},
    transcript:[{role:"assistant",content:"I recommend a four-day trip to Araku Valley."}]});
  t.mock.method(Session,"findOne",async()=>session);
  t.mock.method(session,"save",async()=>session);
  const route=router.stack.find(layer=>layer.route?.path==="/" && layer.route.methods.post).route.stack.at(-1).handle;
  const result=await route({user:{id:"accept-test"},body:{message:"ok then continue with that"}},{
    json(body){return body;},status(code){assert.fail("Unexpected status "+code);},
  });
  assert.equal(result.type,"itinerary");
  assert.deepEqual(result.data.map(day=>day.day),[1,2,3,4]);
  assert.equal(result.meta.from,"Visakhapatnam");
  assert.equal(result.meta.to,"Araku Valley");
  assert.equal(result.feasibility,"unavailable");
  assert.equal(result.pricing.completeTotal,null);
});

test("where is Day 1 reuses the accepted four-day itinerary without asking for duration again", async t => {
  const Session = require("../models/ChatSession");
  const router = require("../routes/chat");
  const itinerary = { type: "itinerary", data: [1, 2, 3, 4].map(day => ({ day, schedule: [] })) };
  const session = new Session({ userId: "day-one-test", step: "completed",
    trip: { source: "Visakhapatnam", destination: "Araku Valley", days: 4, travellers: 2, itinerary },
    transcript: [{ role: "user", content: "Plan a four-day Araku Valley trip" },
      { role: "assistant", content: "Day 1: Leave Visakhapatnam. And how many days are you planning for?" }] });
  t.mock.method(Session, "findOne", async () => session);
  t.mock.method(session, "save", async () => session);
  const route = router.stack.find(layer => layer.route?.path === "/" && layer.route.methods.post).route.stack.at(-1).handle;
  const result = await route({ user: { id: "day-one-test" }, body: { message: "where is day1" } }, {
    json(body) { return body; }, status(code) { assert.fail("Unexpected status " + code); },
  });
  assert.equal(result.type, "itinerary");
  assert.deepEqual(result.data.map(day => day.day), [1, 2, 3, 4]);
  assert.equal(session.trip.days, 4);
  assert.doesNotMatch(JSON.stringify(result), /how many days are you planning/i);
});
