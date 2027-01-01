"use strict";

const { distanceKm } = require("../discoveryClassification");

const DAY_START = 9 * 60;
const DAY_END = 18 * 60;
const LUNCH_START = 12 * 60 + 30;
const LUNCH_END = 13 * 60 + 15;
const MAX_PLACES = 12;
const MAX_DAYS = 14;

const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const validCoord = (place) => [place?.lat, place?.lng].every(value =>
  (typeof value === "number" || (typeof value === "string" && value.trim())) && Number.isFinite(Number(value))) &&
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
  for (const key of ["origin", "destination"]) {
    if (input[key] != null && (typeof input[key] !== "string" || input[key].length > 120 || /[|\x00-\x1f]/.test(input[key]))) {
      throw new RangeError("Enter valid city names");
    }
  }
  if (input.origin?.trim() && !input.destination?.trim()) throw new RangeError("Choose a destination for the journey");
  if (input.accommodation != null && !validCoord(input.accommodation)) throw new RangeError("Check accommodation coordinates");
  if (input.roundTrip != null && typeof input.roundTrip !== "boolean") throw new RangeError("Invalid return journey choice");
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
  if (input.rooms != null && (!Number.isInteger(input.rooms) || input.rooms < 1 || input.rooms > travellers)) {
    throw new RangeError("Choose between one room and one room per traveller");
  }
  if (places.some(p => p.preferredDay != null && (!Number.isInteger(p.preferredDay) || p.preferredDay < 1 || p.preferredDay > days))) {
    throw new RangeError("A stop is assigned outside the trip dates");
  }
  const hotelTimes = {};
  for (const field of ["checkIn", "checkOut"]) {
    if (!input[field]) continue;
    const value = typeof input[field] === "string" ? minuteOfDay(input[field].replace(":", "")) : null;
    if (value == null || days === 1 || input.hotelType === "none") throw new RangeError("Check hotel times and overnight stay");
    hotelTimes[field] = value;
  }
  const budget = input.budget == null || input.budget === "" ? null : Number(input.budget);
  if (budget != null && (!Number.isFinite(budget) || budget < 0)) throw new RangeError("Budget must be a non-negative amount");
  const outboundMinutes = Number(input.outboundMinutes || 0);
  const returnMinutes = Number(input.returnMinutes || 0);
  if (![outboundMinutes, returnMinutes].every((minutes) => Number.isInteger(minutes) && minutes >= 0 && minutes <= 10080)) {
    throw new RangeError("Intercity travel allowances must be between 0 and 10080 minutes");
  }
  return { places, travellers, transportMode, days, budget, startDate: input.startDate || null,
    outboundMinutes, returnMinutes: input.roundTrip === false ? 0 : returnMinutes, ...hotelTimes,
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
  if (periods.length === 1 && periods[0]?.open?.day === 0 && periods[0].open.time === "0000" && !periods[0].close) {
    return { windows: [[DAY_START, DAY_END]], status: "provider" };
  }
  for (const period of periods) {
    const open = minuteOfDay(period?.open?.time);
    const close = minuteOfDay(period?.close?.time);
    const openDay = period?.open?.day;
    const closeDay = period?.close?.day ?? openDay;
    if (open == null || close == null || !Number.isInteger(openDay) || openDay < 0 || openDay > 6) continue;
    if (openDay === day && closeDay === day && close > open) windows.push([open, close]);
    if ((openDay + 1) % 7 === closeDay) {
      if (openDay === day) windows.push([open, 1440]);
      if (closeDay === day) windows.push([0, close]);
    }
  }
  return { windows: windows.sort((a,b) => a[0] - b[0]), status: "provider" };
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
  if (element?.status === "OK" && Number.isFinite(element.duration?.value) && Number.isFinite(element.distance?.value) && element.duration.value >= 0 && element.distance.value >= 0) {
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
  let overnightIndex = null;
  const reasons = new Map();
  const outboundEnd = DAY_START + input.outboundMinutes;
  const returnStart = (input.days - 1) * 1440 + DAY_END - input.returnMinutes;
  const buffer = input.preferences.pace === "relaxed" ? 20 : 10;
  if (input.checkIn != null && input.checkIn < outboundEnd) throw new RangeError("Hotel check-in is before arrival");
  if (input.checkOut != null && input.checkOut + 30 > DAY_END - input.returnMinutes) throw new RangeError("Hotel check-out overlaps the return journey");

  for (let dayIndex = 0; dayIndex < input.days; dayIndex++) {
    const date = input.startDate ? new Date(Date.parse(`${input.startDate}T00:00:00Z`) + dayIndex * 86400000).toISOString().slice(0, 10) : null;
    const day = { day: dayIndex + 1, date, slots: [], breaks: [{ type: "meal", start: clock(LUNCH_START), end: clock(LUNCH_END), status: "planned" }] };
    let cursor = Math.max(DAY_START, outboundEnd - dayIndex * 1440);
    let dayEnd = Math.min(DAY_END, returnStart - dayIndex * 1440);
    if (dayIndex === 0 && input.checkIn != null) {
      cursor = Math.max(cursor, input.checkIn + 30);
      day.hotelCheckIn = clock(input.checkIn);
    }
    if (dayIndex === input.days - 1 && input.checkOut != null) {
      dayEnd = Math.min(dayEnd, input.checkOut);
      day.hotelCheckOut = clock(input.checkOut);
    }
    if (cursor >= LUNCH_END || dayEnd <= LUNCH_START) day.breaks = [];
    day.visitWindow = cursor < dayEnd ? { start: clock(cursor), end: clock(dayEnd) } : null;
    let previousIndex = input.accommodation ? null : overnightIndex;
    let previousPlace = input.accommodation || overnightLocation;

    while (remaining.size) {
      const candidates = [];
      for (const index of remaining) {
        const place = input.places[index];
        if (place.preferredDay && place.preferredDay !== day.day) continue;
        if (input.preferences.wheelchair && place.wheelchairAccessible !== true) {
          reasons.set(index, place.wheelchairAccessible === false ? "Entrance marked inaccessible" : "Wheelchair access could not be confirmed");
          continue;
        }
        if (!day.visitWindow) { if (!reasons.has(index)) reasons.set(index, "Journey or hotel commitments use the entire visit window"); continue; }
        const leg = previousIndex == null && previousPlace ? estimatedLeg(previousPlace, place, input.transportMode)
          : matrixLeg(matrix, previousIndex, index, input.places, input.transportMode);
        if (leg.minutes == null || leg.minutes > 180) {
          reasons.set(index, leg.minutes == null ? "Route provider reported no connection" : "Travel leg exceeds the three-hour limit");
          continue;
        }
        const hours = openingWindows(place, date);
        const visit = visitMinutes(place, input.preferences);
        if (!hours.windows.length) {
          if (!reasons.has(index)) reasons.set(index, "No usable opening period on the selected dates");
          continue;
        }
        const transfer = leg.minutes + (previousPlace ? buffer : 0);
        const arrival = cursor < LUNCH_END && cursor + transfer > LUNCH_START
          ? LUNCH_END + transfer : cursor + transfer;
        const hotelLeg = input.accommodation ? estimatedLeg(place, input.accommodation, input.transportMode) : null;
        const back = hotelLeg ? hotelLeg.minutes + buffer : 0;
        const fit = fitVisit(arrival, visit, hours.windows, dayEnd - back);
        const backStart = fit && back && fit.end < LUNCH_END && fit.end + back > LUNCH_START ? LUNCH_END : fit?.end;
        if (!fit || backStart + back > dayEnd || (hotelLeg && hotelLeg.minutes > 180)) {
          reasons.set(index, "Visit, transfer and meal breaks do not fit the available opening and travel windows");
          continue;
        }
        candidates.push({ index, place, leg, hours, visit, fit, hotelLeg, backStart });
        if (input.preferences.fixedOrder) break;
      }
      if (!candidates.length) break;
      candidates.sort((a, b) => a.fit.end - b.fit.end || a.leg.minutes - b.leg.minutes);
      const chosen = candidates[0];
      const { index, place, leg, hours, visit, fit } = chosen;
      anyHoursUnverified ||= hours.status === "unverified";
      anyTravelEstimated ||= Boolean(chosen.hotelLeg) || leg.source === "geodesic_estimate";
      if (chosen.hotelLeg) day.hotelReturn = { ...chosen.hotelLeg, start: clock(chosen.backStart), bufferMinutes: buffer };
      day.slots.push({
        time: clock(fit.start), start: clock(fit.start), end: clock(fit.end),
        duration: `${visit} min`, visitDurationMinutes: visit,
        visitDurationSource: Number.isInteger(Number(place.visitDurationMinutes)) && place.visitDurationMinutes >= 30 && place.visitDurationMinutes <= 360 ? "provided" : "estimated",
        bufferMinutes: previousPlace ? buffer : 0, travelMinutes: leg.minutes, travelDistanceKm: leg.distanceKm, travelSource: leg.source,
        openingHoursStatus: hours.status,
        timingNote: hours.status === "provider" ? "Opening period supplied by Places; recheck before visiting" : "Opening hours unavailable; visit time is provisional",
        place,
      });
      remaining.delete(index);
      cursor = fit.end;
      previousIndex = index;
      previousPlace = place;
    }
    if (day.slots.length) {
      overnightLocation = day.slots.at(-1).place;
      overnightIndex = previousIndex;
    }
    schedule.push(day);
  }

  const unscheduled = [...remaining].map((index) => ({ place: input.places[index], reason: reasons.get(index) || "No usable opening window on the selected dates" }));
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
    assumptions: ["Allow " + buffer + " minutes between stops in addition to travel time.", "A visit lasts 90 minutes unless a valid duration was supplied.", "Lunch is reserved from 12:30 to 13:15.",
      "Daily visits are scheduled between 09:00 and 18:00.", "Accommodation is used as the day origin only when coordinates are supplied."],
  };
}

module.exports = { scheduleTrip, validateInput, openingWindows, estimatedLeg, MAX_PLACES };
