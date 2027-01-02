"use strict";

const axios = require("axios");

const QUERY_RADIUS_M = 50000;
const DISCOVERY_RADIUS_KM = 150;
const RING_DISTANCE_KM = 114;
const inFlight = new Map();

function offset(origin, distanceKm, bearingRadians) {
  const angular = distanceKm / 6371;
  const lat = origin.lat * Math.PI / 180;
  const lng = origin.lng * Math.PI / 180;
  const nextLat = Math.asin(Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(bearingRadians));
  const nextLng = lng + Math.atan2(Math.sin(bearingRadians) * Math.sin(angular) * Math.cos(lat), Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat));
  return { lat: nextLat * 180 / Math.PI, lng: ((nextLng * 180 / Math.PI + 540) % 360) - 180 };
}

function searchCenters(origin) {
  return [origin,
    ...Array.from({ length: 6 }, (_, i) => offset(origin, 80, i * Math.PI / 3)),
    ...Array.from({ length: 12 }, (_, i) => offset(origin, RING_DISTANCE_KM, i * Math.PI / 6))];
}

async function searchNearby(origin, key) {
  const centers = searchCenters(origin);
  const responses = [];
  // Three requests at a time bounds provider load; never request charged extra pages automatically.
  for (let i = 0; i < centers.length; i += 3) {
    const batch = await Promise.all(centers.slice(i, i + 3).map(async center => {
      const request = () => axios.get("https://maps.googleapis.com/maps/api/place/nearbysearch/json", {
        params: { location: `${center.lat},${center.lng}`, radius: QUERY_RADIUS_M, type: "tourist_attraction", key },
        timeout: 8000,
      });
      try {
        let response;
        try {
          response = await request();
        } catch (error) {
          const status = error.response?.status;
          if (status !== 429 && !(status >= 500)) throw error;
          await new Promise(resolve => setTimeout(resolve, 200));
          response = await request();
        }
        const { data } = response;
        if (!["OK", "ZERO_RESULTS"].includes(data?.status)) return { ok: false, results: [] };
        return { ok: true, results: data.results || [], hasMore: Boolean(data.next_page_token) };
      } catch { return { ok: false, results: [] }; }
    }));
    responses.push(...batch);
  }
  const byId = new Map();
  for (const result of responses) for (const place of result.results) {
    if (place?.place_id && !byId.has(place.place_id)) byId.set(place.place_id, place);
  }
  return { places: [...byId.values()], queryCount: centers.length,
    failedQueries: responses.filter(item => !item.ok).length,
    hasMore: responses.some(item => item.hasMore), radiusKm: DISCOVERY_RADIUS_KM };
}

async function discoverWithin150Km(origin, key) {
  // Coalesce concurrent requests only. Do not store Places content beyond
  // the in-flight operation; Google restricts caching of its place data.
  const cacheKey = `${origin.lat},${origin.lng}`;
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);
  const pending = searchNearby(origin, key);
  inFlight.set(cacheKey, pending);
  try { return await pending; }
  finally { inFlight.delete(cacheKey); }
}

module.exports = { discoverWithin150Km, searchCenters, QUERY_RADIUS_M, DISCOVERY_RADIUS_KM };
