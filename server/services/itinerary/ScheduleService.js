"use strict";

const { distanceKm } = require("../discoveryClassification");

const DAY_START = 9 * 60;
const DAY_END = 18 * 60;
const LUNCH_START = 12 * 60 + 30;
const LUNCH_END = 13 * 60 + 15;
const MAX_PLACES = 12;
const MAX_DAYS = 14;

const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const validCoord = (place) => Number.isFinite(Number(place?.lat)) && Number.isFinite(Number(place?.lng)) &&
  Math.abs(Number(place.lat)) <= 90 && Math.abs(Number(place.lng)) <= 180;
const dateValue = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const minuteOfDay = (value) => {
  if (typeof value !== "string" || !/^([01]\d|2[0-3])[0-5]\d$/.test(value)) return null;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(2));
};

function validateInput(input) {
  const places = input?.places;
  if (!Array.isArray(places) || places.length < 1 || places.length > MAX_PLACES) throw new RangeError(`Choose 1 to ${MAX_PLACES} places`);
  if (places.some((p) => !p || typeof p.name !== "string" || !p.name.trim() || !validCoord(p))) {
    throw new RangeError("Every selected place needs a name and valid coordinates");
  }
  const travellers = Number(input.travellers ?? 1);
  if (!Number.isInteger(travellers) || travellers < 1 || travellers > 50) throw new RangeError("Travellers must be between 1 and 50");
  const transportMode = input.transportMode || "car";
  if (!["car", "bike", "walking", "bus", "train"].includes(transportMode)) throw new RangeError("Unsupported local transport mode");
  if ((input.startDate || input.endDate) && (!dateValue(input.startDate) || !dateValue(input.endDate))) {
    throw new RangeError("Both travel dates must be valid YYYY-MM-DD dates");
  }
  const days = input.startDate
    ? Math.round((Date.parse(`${input.endDate}T00:00:00Z`) - Date.parse(`${input.startDate}T00:00:00Z`)) / 86400000) + 1
    : (input.days == null ? Math.max(1, Math.ceil(places.length / 3)) : Number(input.days));
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new RangeError(`Trip must span 1 to ${MAX_DAYS} days`);
  const budget = input.budget == null || input.budget === "" ? null : Number(input.budget);
  if (budget != null && (!Number.isFinite(budget) || budget < 0)) throw new RangeError("Budget must be a non-negative amount");
  const outboundMinutes = Number(input.outboundMinutes || 0);
  const returnMinutes = Number(input.returnMinutes || 0);
  if (![outboundMinutes, returnMinutes].every((minutes) => Number.isInteger(minutes) && minutes >= 0 && minutes <= 10080)) {
    throw new RangeError("Intercity travel allowances must be between 0 and 10080 minutes");
  }
  return { places, travellers, transportMode, days, budget, startDate: input.startDate || null,
    outboundMinutes, returnMinutes,
    preferences: input.preferences && typeof input.preferences === "object" ? input.preferences : {},
    accommodation: validCoord(input.accommodation) ? input.accommodation : null };
}

function visitMinutes(place, preferences = {}) {
  const supplied = Number(place.visitDurationMinutes);
  const base = Number.isInteger(supplied) && supplied >= 30 && supplied <= 360 ? supplied : 90;
  return Math.min(360, Math.round(base * (preferences.pace === "relaxed" ? 1.25 : 1)));
}

function openingWindows(place, date) {
  const periods = place.openingPeriods;
  if (!Array.isArray(periods) || !date) return { windows: [[DAY_START, DAY_END]], status: "unverified" };
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const windows = [];
  for (const period of periods) {
    if (period?.open?.day !== day) continue;
    const open = minuteOfDay(period.open.time);
    const close = period.close ? minuteOfDay(period.close.time) : 24 * 60;
    if (open != null && close != null && close > open) windows.push([open, close]);
  }
  return { windows, status: "provider" };
}

function estimatedLeg(from, to, mode) {
  if (!from) return { minutes: 0, distanceKm: 0, source: "day_start" };
  const direct = distanceKm({ lat: Number(from.lat), lng: Number(from.lng) }, { lat: Number(to.lat), lng: Number(to.lng) });
  const roadKm = direct * (mode === "walking" ? 1.2 : 1.4);
  const speed = mode === "walking" ? 4.5 : mode === "bike" ? 25 : mode === "bus" ? 25 : mode === "train" ? 45 : 35;
  return { minutes: Math.ceil(roadKm / speed * 60 + (mode === "walking" ? 0 : 10)), distanceKm: Math.round(roadKm * 10) / 10, source: "geodesic_estimate" };
}

function matrixLeg(matrix, fromIndex, toIndex, places, mode) {
  if (fromIndex == null) return { minutes: 0, distanceKm: 0, source: "day_start" };
  const element = matrix?.[fromIndex]?.[toIndex];
  if (element?.status === "OK" && Number.isFinite(element.duration?.value) && Number.isFinite(element.distance?.value)) {
    return { minutes: Math.ceil(element.duration.value / 60), distanceKm: Math.round(element.distance.value / 100) / 10, source: "google_distance_matrix" };
  }
  if (element?.status && element.status !== "OK") return { minutes: null, distanceKm: null, source: "unreachable" };
  return estimatedLeg(places[fromIndex], places[toIndex], mode);
}

function fitVisit(arrival, duration, windows, dayEnd = DAY_END) {
  for (const [open, close] of windows) {
    let start = Math.max(arrival, open, DAY_START);
    if (start < LUNCH_END && start + duration > LUNCH_START) start = Math.max(start, LUNCH_END);
    const end = start + duration;
    if (end <= Math.min(close, dayEnd)) return { start, end };
  }
  return null;
}

function scheduleTrip(raw, matrix = null) {
  const input = validateInput(raw);
  const remaining = new Set(input.places.map((_, i) => i));
  const schedule = [];
  let anyHoursUnverified = false;
  let anyTravelEstimated = !matrix;
  let overnightLocation = input.accommodation;

  for (let dayIndex = 0; dayIndex < input.days; dayIndex++) {
    const date = input.startDate ? new Date(Date.parse(`${input.startDate}T00:00:00Z`) + dayIndex * 86400000).toISOString().slice(0, 10) : null;
    const day = { day: dayIndex + 1, date, slots: [], breaks: [{ type: "meal", start: clock(LUNCH_START), end: clock(LUNCH_END), status: "planned" }] };
    let cursor = DAY_START + (dayIndex === 0 ? input.outboundMinutes : 0);
    const dayEnd = DAY_END - (dayIndex === input.days - 1 ? input.returnMinutes : 0);
    let previousIndex = null;
    let previousPlace = input.accommodation || overnightLocation;

    while (remaining.size) {
      const candidates = [];
      for (const index of remaining) {
        const place = input.places[index];
        const leg = previousIndex == null && previousPlace ? estimatedLeg(previousPlace, place, input.transportMode)
          : matrixLeg(matrix, previousIndex, index, input.places, input.transportMode);
        if (leg.minutes == null || leg.minutes > 180) continue;
        const hours = openingWindows(place, date);
        const visit = visitMinutes(place, input.preferences);
        const arrival = cursor < LUNCH_END && cursor + leg.minutes > LUNCH_START
          ? LUNCH_END + leg.minutes : cursor + leg.minutes;
        const fit = fitVisit(arrival, visit, hours.windows, dayEnd);
        if (fit) candidates.push({ index, place, leg, hours, visit, fit });
      }
      if (!candidates.length) break;
      candidates.sort((a, b) => a.fit.end - b.fit.end || a.leg.minutes - b.leg.minutes);
      const chosen = candidates[0];
      const { index, place, leg, hours, visit, fit } = chosen;
      anyHoursUnverified ||= hours.status === "unverified";
      anyTravelEstimated ||= leg.source === "geodesic_estimate";
      day.slots.push({
        time: clock(fit.start), start: clock(fit.start), end: clock(fit.end),
        duration: `${visit} min`, visitDurationMinutes: visit,
        visitDurationSource: Number.isInteger(Number(place.visitDurationMinutes)) ? "provided" : "estimated",
        travelMinutes: leg.minutes, travelDistanceKm: leg.distanceKm, travelSource: leg.source,
        openingHoursStatus: hours.status,
        timingNote: hours.status === "provider" ? "Opening period supplied by Places; recheck before visiting" : "Opening hours unavailable; visit time is provisional",
        place,
      });
      remaining.delete(index);
      cursor = fit.end;
      previousIndex = index;
      previousPlace = place;
    }
    if (day.slots.length) overnightLocation = day.slots.at(-1).place;
    schedule.push(day);
  }

  const unscheduled = [...remaining].map((index) => ({ place: input.places[index], reason: "No valid time within the selected dates, opening windows and three-hour leg limit" }));
  const scheduledCount = schedule.reduce((total, day) => total + day.slots.length, 0);
  if (scheduledCount + unscheduled.length !== input.places.length || schedule.some((day) => day.slots.some((slot, i) => i > 0 && slot.start < day.slots[i - 1].end))) {
    throw new Error("Schedule validation failed");
  }
  return {
    days: input.days, travellers: input.travellers, transportMode: input.transportMode, schedule,
    totalPlaces: input.places.length, scheduledCount, unscheduled,
    feasibility: unscheduled.length ? "incomplete" : (anyHoursUnverified || anyTravelEstimated ? "provisional" : "provider_routed"),
    feasibilityNote: unscheduled.length ? "Some selected places could not fit. Review the unscheduled list and intercity travel allowances."
      : anyHoursUnverified || anyTravelEstimated ? "Times include estimates or unverified opening hours; confirm before travelling. Intercity travel is reserved from 09:00 on arrival day and before 18:00 on departure day when a route duration is available."
        : "Travel legs use provider durations and supplied opening periods; reconfirm before travelling.",
    budget: input.budget == null ? null : { requested: input.budget, status: "unverified", note: "No verified price data was supplied for these stops." },
    assumptions: ["A visit lasts 90 minutes unless a valid duration was supplied.", "Lunch is reserved from 12:30 to 13:15.",
      "Daily visits are scheduled between 09:00 and 18:00.", "Accommodation is used as the day origin only when coordinates are supplied."],
  };
}

module.exports = { scheduleTrip, validateInput, openingWindows, estimatedLeg, MAX_PLACES };
