"use strict";

const ATTRACTIONS = new Set([
  "tourist_attraction", "natural_feature", "park", "museum", "art_gallery",
  "hindu_temple", "place_of_worship", "church", "mosque", "synagogue",
  "aquarium", "zoo", "amusement_park", "national_park", "historical_landmark",
  "cultural_landmark", "monument", "beach", "hiking_area", "observation_deck",
]);
const SERVICES = new Set([
  "travel_agency", "lodging", "restaurant", "cafe", "bar", "parking",
  "school", "university", "secondary_school", "primary_school", "bank",
  "local_government_office", "real_estate_agency", "car_dealer", "store",
  "shopping_mall", "gas_station", "transit_station", "bus_station", "train_station",
  "intersection", "route", "street_address", "premise", "subpremise",
]);
const CATEGORY_TYPES = {
  beach: ["beach", "natural_feature", "tourist_attraction"],
  mountains: ["natural_feature", "park", "tourist_attraction"],
  heritage: ["historical_landmark", "cultural_landmark", "monument", "museum", "tourist_attraction"],
  adventure: ["amusement_park", "hiking_area", "park", "tourist_attraction"],
  nature: ["natural_feature", "park", "national_park", "beach", "tourist_attraction"],
  family: ["park", "museum", "zoo", "aquarium", "amusement_park", "tourist_attraction"],
  spiritual: ["hindu_temple", "place_of_worship", "church", "mosque", "synagogue"],
  temple: ["hindu_temple", "place_of_worship"],
  museum: ["museum", "art_gallery"],
  food: ["restaurant", "cafe"],
  shopping: ["shopping_mall", "store"],
};

function distanceKm(origin, location) {
  if (!origin || !location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return null;
  const toRad = (v) => v * Math.PI / 180;
  const dLat = toRad(location.lat - origin.lat);
  const dLng = toRad(location.lng - origin.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(origin.lat)) * Math.cos(toRad(location.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function classifyPlace(place, category = "", origin = null, maxDistanceKm = 50) {
  const types = new Set(place?.types || []);
  const allowed = CATEGORY_TYPES[category] || [...ATTRACTIONS];
  const hasAllowedType = allowed.some((type) => types.has(type));
  const conflictingService = [...SERVICES].some((type) => types.has(type));
  const explicitService = category === "food" || category === "shopping";
  const location = place?.geometry?.location;
  const distance = distanceKm(origin, location);
  if (!place?.place_id || !place?.name || !hasAllowedType || (!explicitService && conflictingService)) return null;
  if (origin && (distance == null || distance > maxDistanceKm)) return null;
  const specific = allowed.some((type) => type !== "tourist_attraction" && types.has(type));
  const rating = Number.isFinite(place.rating) ? place.rating : 0;
  const reviews = Number.isFinite(place.user_ratings_total) ? place.user_ratings_total : 0;
  // A small category bonus keeps genuine attractions eligible without letting
  // low-review temples outrank widely visited landmarks by type alone.
  return { place, distanceKm: distance, score: (specific ? 6 : 0) + rating * 4 + Math.log1p(reviews) * 3 - (distance || 0) * 0.3 };
}

function selectPlaces(results, category = "", origin = null, limit = 20, maxDistanceKm = 50) {
  const seen = new Set();
  return (results || []).map((place) => classifyPlace(place, category, origin, maxDistanceKm))
    .filter(Boolean).sort((a, b) => b.score - a.score)
    .filter(({ place }) => {
      if (seen.has(place.place_id)) return false;
      seen.add(place.place_id);
      return true;
    }).slice(0, limit);
}

module.exports = { classifyPlace, selectPlaces, distanceKm };
