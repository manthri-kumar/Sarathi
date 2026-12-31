const axios = require("axios");

// Straight-line-to-road correction used only by the Places-geocode
// fallback below. A pure haversine (as-the-crow-flies) distance
// understates real road travel meaningfully, so this is a rough
// multiplier, not a precise routing calculation.
const ROAD_DISTANCE_FACTOR = 1.25;

const toRad = (deg) => (deg * Math.PI) / 180;
const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Strips trailing commas/semicolons/whitespace left over from typos
// like "Visakhapatna," (seen verbatim in production logs) before
// either API call — both Distance Matrix and Places geocoding can
// fail or mis-resolve on trailing punctuation.
const normalizeCityInput = (value) =>
  String(value || "").trim().replace(/[,;\s]+$/, "");

// Geocodes a place name via Google Places Text Search — the same
// endpoint your nearby-search already calls successfully in
// production ("Google Places Status: OK"). Used as a fallback when
// Distance Matrix is unavailable (e.g. REQUEST_DENIED because that
// specific API isn't in this key's Cloud Console allow-list).
const geocodePlace = async (query) => {
  try {
    const res = await axios.get(
      "https://maps.googleapis.com/maps/api/place/textsearch/json",
      { params: { query, key: process.env.GOOGLE_API_KEY }, timeout: 8000 }
    );
    const loc = res.data?.results?.[0]?.geometry?.location;
    if (!loc) {
      console.log("[ROUTE] Places geocode found nothing", {
        query,
        status: res.data?.status,
      });
      return null;
    }
    return { lat: loc.lat, lng: loc.lng };
  } catch (err) {
    console.log("[ROUTE] Places geocode request threw", {
      query,
      message: err.message,
    });
    return null;
  }
};

const getRoute = async (origin, destination) => {
  const cleanOrigin = normalizeCityInput(origin);
  const cleanDestination = normalizeCityInput(destination);
  if (!cleanOrigin || !cleanDestination || !process.env.GOOGLE_API_KEY) return null;

  // Primary: Distance Matrix — gives real road distance + duration
  // when this API key is authorized for it.
  try {
    const res = await axios.get(
      "https://maps.googleapis.com/maps/api/distancematrix/json",
      {
        params: {
          origins: cleanOrigin,
          destinations: cleanDestination,
          key: process.env.GOOGLE_API_KEY,
        },
        timeout: 8000,
      }
    );
    const el = res.data?.rows?.[0]?.elements?.[0];
    if (el && el.status === "OK") {
      return {
        km: Math.round(el.distance.value / 1000),
        durationText: el.duration.text,
        durationMinutes: Math.ceil(el.duration.value / 60),
      };
    }
    console.log(
      "[ROUTE] Distance Matrix failed — falling back to Places geocode + haversine",
      {
        origin: cleanOrigin,
        destination: cleanDestination,
        topLevelStatus: res.data?.status,
        elementStatus: el?.status,
        errorMessage: res.data?.error_message || null,
      }
    );
  } catch (err) {
    console.log(
      "[ROUTE] Distance Matrix request threw — falling back to Places geocode + haversine",
      { origin: cleanOrigin, destination: cleanDestination, message: err.message }
    );
  }

  // Fallback: geocode both ends via Places (already authorized for
  // this key per production logs) and estimate road distance from
  // straight-line distance. This IS an estimate, not a routed
  // distance — the `estimated: true` flag lets callers label it
  // honestly if they choose to surface that distinction.
  const [originPoint, destPoint] = await Promise.all([
    geocodePlace(cleanOrigin),
    geocodePlace(cleanDestination),
  ]);
  if (!originPoint || !destPoint) return null;

  const straightKm = haversineKm(
    originPoint.lat, originPoint.lng,
    destPoint.lat, destPoint.lng
  );
  const km = Math.round(straightKm * ROAD_DISTANCE_FACTOR);
  const hours = km / 60; // rough average-speed assumption, estimate only
  const durationText =
    hours < 1 ? `${Math.round(hours * 60)} min (est.)` : `${hours.toFixed(1)} hr (est.)`;

  return { km, durationText, durationMinutes: Math.ceil(hours * 60), estimated: true };
};

const BUS_TYPES = ["Ordinary", "Express", "Super Luxury", "Sleeper", "AC Sleeper"];
const FLIGHT_CLASSES = ["Economy", "Premium Economy", "Business"];

const preferenceMenu = (title, options) => title + "\n" +
  options.map((name, index) => `${index + 1}. ${name}`).join("\n") +
  "\nI’ll check prices and availability for your travel dates.";
const busMenu = () => preferenceMenu("🚌 Choose your preferred bus type.", BUS_TYPES);
const flightMenu = () => preferenceMenu("✈️ Choose your preferred cabin.", FLIGHT_CLASSES);

module.exports = { getRoute, BUS_TYPES, busMenu, FLIGHT_CLASSES, flightMenu };
