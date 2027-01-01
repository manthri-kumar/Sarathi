"use strict";

const axios = require("axios");

async function resolveTempleIdentity(placeId, { get = axios.get, signal, key = process.env.GOOGLE_PLACES_KEY || process.env.GOOGLE_API_KEY } = {}) {
  if (typeof placeId !== "string" || !/^[A-Za-z0-9_:-]{8,200}$/.test(placeId)) throw new RangeError("Valid temple Place ID required");
  if (!key) throw new Error("Places provider is not configured");
  const { data } = await get("https://maps.googleapis.com/maps/api/place/details/json", {
    params: { place_id: placeId, fields: "place_id,name,formatted_address,geometry,types,opening_hours,website", key },
    timeout: 8000, signal, maxRedirects: 0,
  });
  if (data?.status !== "OK" || !data.result) throw new Error("Selected temple could not be resolved");
  const place = data.result;
  if (!Array.isArray(place.types) || !place.types.some((type) => ["hindu_temple", "place_of_worship"].includes(type))) {
    throw new RangeError("Selected place is not classified as a temple or place of worship");
  }
  if ((place.place_id && place.place_id !== placeId) || !place.name?.trim() ||
      (!place.formatted_address && !Number.isFinite(place.geometry?.location?.lat))) {
    throw new RangeError("Place identity could not be confirmed");
  }
  return {
    placeId: place.place_id || placeId,
    name: place.name,
    address: place.formatted_address || "",
    lat: place.geometry?.location?.lat ?? null,
    lng: place.geometry?.location?.lng ?? null,
    openNow: place.opening_hours?.open_now ?? null,
    website: typeof place.website === "string" && /^https:\/\//.test(place.website) ? place.website : null,
  };
}

module.exports = { resolveTempleIdentity };
