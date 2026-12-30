"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { scheduleTrip } = require("../services/itinerary/ScheduleService");

const place = (name, lat, openingPeriods = null) => ({ name, placeId: name, lat, lng: 83.2,
  visitDurationMinutes: 90, openingPeriods });
const monday = [{ open: { day: 1, time: "0900" }, close: { day: 1, time: "1700" } }];

test("schedules a multi-day trip with bounded visits, lunch and no dropped stops", () => {
  const places = Array.from({ length: 6 }, (_, i) => place(`Stop ${i}`, 17.6 + i * 0.005));
  const result = scheduleTrip({ places, startDate: "2026-12-28", endDate: "2026-12-29", travellers: 2 });
  assert.equal(result.unscheduled.length, 0);
  assert.equal(result.scheduledCount, 6);
  assert.equal(result.schedule.length, 2);
  for (const day of result.schedule) for (let i = 0; i < day.slots.length; i++) {
    const slot = day.slots[i];
    assert.ok(slot.start >= "09:00" && slot.end <= "18:00");
    assert.ok(slot.end <= "12:30" || slot.start >= "13:15");
    if (i) assert.ok(slot.start >= day.slots[i - 1].end);
  }
  assert.equal(result.feasibility, "provisional");
});

test("respects supplied opening periods and reports a closed stop", () => {
  const result = scheduleTrip({ places: [place("Open", 17.6, monday), place("Closed", 17.61, [])],
    startDate: "2026-12-28", endDate: "2026-12-28" });
  assert.deepEqual(result.schedule[0].slots.map((slot) => slot.place.name), ["Open"]);
  assert.deepEqual(result.unscheduled.map((item) => item.place.name), ["Closed"]);
  assert.equal(result.schedule[0].slots[0].openingHoursStatus, "provider");
});

test("rejects invalid dates and coordinates before provider work", () => {
  assert.throws(() => scheduleTrip({ places: [place("A", 17.6)], startDate: "2026-12-30", endDate: "2026-12-28" }), /Trip must span/);
  assert.throws(() => scheduleTrip({ places: [{ name: "Missing location" }] }), /coordinates/);
});

test("does not teleport to a distant place on the next day", () => {
  const result = scheduleTrip({ places: [place("Near", 17.6), place("Far", 22.6)], days: 2 });
  assert.equal(result.scheduledCount, 1);
  assert.equal(result.unscheduled.length, 1);
  assert.equal(result.feasibility, "incomplete");
});

test("reserves arrival and return travel before scheduling destination visits", () => {
  const places = Array.from({ length: 8 }, (_, i) => place(`Visit ${i}`, 17.6 + i * 0.005));
  const result = scheduleTrip({ places, days: 2, outboundMinutes: 90, returnMinutes: 90 });
  assert.ok(result.schedule[0].slots.length > 0);
  assert.ok(result.schedule[1].slots.length > 0);
  assert.ok(result.schedule[0].slots.every((slot) => slot.start >= "10:30"));
  assert.ok(result.schedule[1].slots.every((slot) => slot.end <= "16:30"));
});
