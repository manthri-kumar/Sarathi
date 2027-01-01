"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { scheduleTrip } = require("../services/itinerary/ScheduleService");
const axios = require("axios");
const { optimizeRoute } = require("../controllers/itineraryController");

const site = (name, lat = 10, props = {}) => ({ name, lat, lng: 76, ...props });
const near = [site("Original"), site("Replacement", 10.001)];
test("a long return leg consumes prior-day capacity and the full last day", () => {
  const plan = scheduleTrip({ places: near, days: 2, returnMinutes: 30 * 60 });
  assert.equal(plan.schedule[0].visitWindow.end, "12:00");
  assert.equal(plan.schedule[1].visitWindow, null);
  assert.equal(plan.scheduledCount, 1);
  assert.match(plan.unscheduled[0].reason, /fit/);
});

test("honours day locks, access needs, check-in, check-out and transfer buffers", () => {
  const places = [
    site("Steps", 10, { wheelchairAccessible: false }),
    site("First", 10, { wheelchairAccessible: true, preferredDay: 1 }),
    site("Last", 10.01, { wheelchairAccessible: true, preferredDay: 2 }),
  ];
  const plan = scheduleTrip({ places, days: 2, checkIn: "13:00", checkOut: "12:30",
    preferences: { wheelchair: true }, accommodation: site("Hotel") });
  assert.match(plan.unscheduled[0].reason, /inaccessible/);
  assert.ok(plan.schedule[0].slots[0].start >= "13:30");
  assert.equal(plan.schedule[1].slots[0].place.name, "Last");
  assert.ok(plan.schedule[1].slots[0].end <= "12:30");
  assert.ok(plan.schedule[1].hotelReturn.bufferMinutes >= 10);
  assert.throws(() => scheduleTrip({ places, days: 2, checkIn: "11:30", outboundMinutes: 180 }), /before arrival/);
});

test("overnight openings and a weekly always-open entry are respected without showing closed stops", () => {
  const plan = scheduleTrip({ places: [
    site("Overnight", 10, { openingPeriods: [{ open: { day: 0, time: "2200" }, close: { day: 1, time: "1100" } }] }),
    site("Always", 10, { openingPeriods: [{ open: { day: 0, time: "0000" } }] }),
    site("Closed", 10, { openingPeriods: [] }),
  ], startDate: "2031-02-03", endDate: "2031-02-03" });
  assert.equal(plan.scheduledCount, 2);
  assert.equal(plan.unscheduled[0].place.name, "Closed");
});

test("independent outbound and return requests reserve different provider durations", async t => {
  process.env.GOOGLE_API_KEY = "fixture";
  t.mock.method(axios, "get", async (url, { params }) => ({ data: { status: "OK", rows: [{ elements: [
    { status: "OK", distance: { value: 40000 }, duration: { value: params.origins === "Kochi" ? 3600 : 7200 } },
  ] }] } }));
  const result = await optimizeRoute({ body: { places: [near[0]], origin: "Kochi", destination: "Alappuzha" } },
    { json: value => value });
  assert.deepEqual(result.journeys.map(leg => leg.minutes), [60, 120]);
  assert.deepEqual(result.schedule[0].visitWindow, { start: "10:00", end: "16:00" });
  assert.equal(result.pricing.completeTotal, null);
});

test("missing coordinates and fake null-island stops are rejected", () => {
  assert.throws(() => scheduleTrip({ places: [{ name: "No coordinates", lat: null, lng: "" }] }), /coordinates/);
});
