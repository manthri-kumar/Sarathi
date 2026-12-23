export function buildTripPayload({ itinerary, places, travellers, startDate, endDate }) {
  const savedPlaces = Array.isArray(places) ? places : [];
  const firstPlace = savedPlaces[0];
  const destination = firstPlace?.city || firstPlace?.destination || null;

  return {
    name: destination || "My Trip",
    destination,
    places: savedPlaces,
    travellers: travellers ?? null,
    startDate: startDate || null,
    endDate: endDate || null,
    itinerary: itinerary || null,
  };
}
