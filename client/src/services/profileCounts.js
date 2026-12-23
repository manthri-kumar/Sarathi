export function getProfileCounts(tripsResponse, savedResponse) {
  const trips = Array.isArray(tripsResponse?.trips) ? tripsResponse.trips : [];
  const saved = Array.isArray(savedResponse) ? savedResponse : [];
  return { trips: trips.length, saved: saved.length };
}
