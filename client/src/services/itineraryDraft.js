export const initialPreferences = {
  origin: "", hotelType: "none", rooms: 1, roundTrip: true, checkIn: "", checkOut: "",
  outboundMinutes: "", returnMinutes: "", wheelchair: false, fixedOrder: false,
};

export function draftStorageKey() {
  try {
    const user = JSON.parse(localStorage.getItem("user"));
    const owner = user?._id || user?.id;
    return owner ? "sarathiPlan:" + owner : null;
  } catch { return null; }
}

export function orderedStops(places) {
  const result = {};
  for (const [index, item] of places.entries()) {
    if (!item?.name || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
      throw new Error("One saved place lacks location details. Open its original plan to review it.");
    }
    const id = item.placeId || item.id || "saved-stop-" + index;
    if (Object.hasOwn(result, id)) throw new Error("The saved plan contains duplicate stops. The original has been preserved.");
    result[id] = { ...item, id };
  }
  return result;
}

export function plannerInput({ places, city, startDate, endDate, travellers, transportMode, pace, budget, settings }) {
  const stay = settings.hotelType !== "none" && startDate !== endDate;
  const intercity = Boolean(settings.origin.trim() && city.trim() && settings.origin.trim().toLowerCase() !== city.trim().toLowerCase());
  return {
    places, travellers, transportMode, startDate: startDate || null, endDate: endDate || null,
    origin: settings.origin.trim(), destination: city.trim(), roundTrip: settings.roundTrip,
    hotelType: stay ? settings.hotelType : "none",
    ...(stay && { rooms: Number(settings.rooms), checkIn: settings.checkIn, checkOut: settings.checkOut }),
    ...(intercity && { outboundMinutes: Number(settings.outboundMinutes), returnMinutes: settings.roundTrip ? Number(settings.returnMinutes) : 0 }),
    preferences: { pace, wheelchair: settings.wheelchair, fixedOrder: settings.fixedOrder },
    budget: budget === "" ? null : Number(budget),
  };
}

export function reviseDay(previous, plan, dayNumber) {
  const slots = previous.schedule.flatMap(day => day.slots.map(slot => ({
    ...slot.place, preferredDay: day.day,
  })));
  const used = new Set(slots.map(place => place.id || place.placeId));
  const target = slots.filter(place => place.preferredDay === dayNumber);
  if (target.length > 1) {
    const first = slots.indexOf(target[0]);
    const last = slots.indexOf(target.at(-1));
    [slots[first], slots[last]] = [slots[last], slots[first]];
  }
  return [...slots, ...plan.filter(place => !used.has(place.id || place.placeId))
    .map(place => ({ ...place, preferredDay: dayNumber }))];
}

export function persistentItinerary(itinerary, settings, transportMode, pace) {
  const data = { ...itinerary, settings, transportMode, pace };
  delete data.pricing;
  return data;
}
