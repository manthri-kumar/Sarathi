"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

process.env.GROQ_API_KEY = "offline-test";
delete process.env.GOOGLE_API_KEY;
const router = require("../routes/chat");
const Session = require("../models/ChatSession");
const Trip = require("../models/Trip");
const { registerProvider } = require("../services/pricing/ProviderRegistry");
const RailRadar = require("../services/transport/RailRadarClient");
const TrainBoard = require("../services/transport/TrainFareService");
const Fares = require("../services/transport/FareSourceService");

test("legacy fare functions return no fare without a complete search and RailRadar is demo-only", async () => {
  for (const fare of [Fares.getTrainFare, Fares.getBusFare, Fares.getFlightFare]) {
    assert.equal((await fare({ distanceKm: 155, travellers: 2 })).amount, null);
  }
  assert.equal((await TrainBoard.search({ distanceKm: 155 })).fare, null);
  process.env.NODE_ENV = "production";
  process.env.SARATHI_RAILRADAR_DEMO = "1";
  process.env.RAILRADAR_API_KEY = "offline-test";
  assert.equal(RailRadar.isDemoEnabled(), false);
  assert.equal((await TrainBoard.getFareBoard({ fromCity: "Kochi", toCity: "Chennai" })).success, false);
  assert.deepEqual(await RailRadar.trainsBetween("ERS", "MAS"), []);
  assert.equal(await RailRadar.trainFare({ trainNumber: "12623", journeyDate: "2031-02-03" }), null);
  process.env.NODE_ENV = "test";
  assert.equal(RailRadar.isDemoEnabled(), true);
  delete process.env.SARATHI_RAILRADAR_DEMO;
  assert.equal(RailRadar.isDemoEnabled(), false);
  delete process.env.RAILRADAR_API_KEY;
});

test("chat keeps Kerala trip context, prices only dated choices and saves the confirmed itinerary without expired offers", async (t) => {
  const requests = [];
  registerProvider({
    id: "offline-transport-fixture", authorized: true, categories: ["transport"],
    async search(request) {
      requests.push(request);
      return request.transport === "bus" ? [{
        category: "transport", amount: 470, taxes: 30, fees: 0, currency: "INR",
        scope: request, quoteId: "test-transport", expiresAt: new Date(Date.now() + 60000).toISOString(),
        classification: "live", availability: "available", coverage: "requested_trip",
        retrievedAt: new Date(Date.now() - 1000).toISOString(), sourceUrl: "https://example.test/fixture",
      }] : [];
    },
  });
  const session = { step: "source", trip: {}, history: [], markModified() {}, async save() {} };
  let saved;
  t.mock.method(Session, "findOne", async () => session);
  t.mock.method(Trip, "create", async (data) => { saved = data; return { id: "saved-test-trip" }; });
  const handler = router.stack.find((item) => item.route?.path === "/" && item.route.methods.post).route.stack.at(-1).handle;
  const send = (message) => handler({ user: { id: "test-user" }, body: { message } }, {
    json(value) { return value; }, status(code) { assert.fail("Unexpected HTTP status " + code); },
  });
  assert.equal((await send("kerala")).plannerStep, "source");
  for (const answer of ["Kochi", "2", "1 week", "6000"]) await send(answer);
  const guidance = await send("i dont have any idea you plan for me");
  assert.match(guidance.reply, /Alappuzha/);
  assert.match(guidance.reply, /6,000/);
  for (const answer of ["yes", "bus", "Ordinary", "budget"]) await send(answer);
  assert.equal(session.step, "dates");
  assert.equal((await send("2020-01-01")).plannerStep, "dates");
  assert.equal(requests.length, 0);
  const { summary } = await send("2031-02-03");
  assert.equal(summary.to, "Alappuzha");
  assert.equal(summary.endDate, "2031-02-09");
  assert.equal(summary.pricing.quotedSubtotal, 500);
  assert.equal(summary.pricing.completeTotal, null);
  assert.equal(summary.pricing.budgetStatus, "incomplete");
  assert.equal(requests.at(-1).transportClass, "Ordinary");
  await send("switch to train");
  assert.equal((await send("SL on train 12623")).summary.pricing.selectedQuotes.length, 0);
  assert.equal(requests.at(-1).trainNumber, "12623");
  assert.equal((await send("change budget to 8k")).summary.budget, 8000);
  assert.equal((await send("one way")).summary.roundTrip, false);
  assert.match((await send("find a cheaper option")).reply, /can't verify|can’t verify/);
  await send("edit dates");
  const count = requests.length;
  assert.equal((await send("skip")).summary.pricing.completeTotal, null);
  assert.equal(requests.length, count);
  assert.equal((await send("check prices")).plannerStep, "dates");
  await send("2031-02-08");
  session.trip.selectedPlaces = [{ name: "Beach", placeId: "beach", lat: 9.49, lng: 76.31 }];
  const confirmed = await send("confirm trip");
  assert.equal(confirmed.type, "itinerary");
  assert.equal(confirmed.pricing.completeTotal, null);
  const beforeSave = requests.length;
  assert.equal((await send("save my trip")).tripId, "saved-test-trip");
  assert.equal(requests.length, beforeSave);
  assert.equal(saved.userId, "test-user");
  assert.equal(saved.itinerary.pricing, undefined);
  assert.deepEqual(saved.itinerary.data, confirmed.data);
  assert.equal((await send("refresh quotes")).type, "tripSummary");
  assert.equal(session.step, "summary");
  assert.equal(session.history.at(-2).content, "refresh quotes");
  assert.equal(session.history.at(-1).role, "assistant");
  assert.ok(session.history.length <= 20);
});
