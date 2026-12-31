export function buildTripPayload({ itinerary, places, destination: selectedDestination, travellers, startDate, endDate, budget }) {
  const savedPlaces = Array.isArray(places) ? places : [];
  const firstPlace = savedPlaces[0];
  const destination = selectedDestination?.trim() || firstPlace?.city || firstPlace?.destination || null;

  return {
    name: destination || "My Trip",
    destination,
    places: savedPlaces,
    travellers: travellers ?? null,
    startDate: startDate || null,
    endDate: endDate || null,
    budget: budget === "" || budget == null ? null : budget,
    itinerary: itinerary || null,
  };
}
