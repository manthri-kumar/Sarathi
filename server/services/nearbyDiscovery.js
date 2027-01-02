"use strict";

const axios = require("axios");

const QUERY_RADIUS_M = 50000;
const DISCOVERY_RADIUS_KM = 150;
const inFlight = new Map();
let quotaReset = 0;

function offset(origin, distanceKm, bearingRadians) {
  const angular = distanceKm / 6371;
  const lat = origin.lat * Math.PI / 180;
  const lng = origin.lng * Math.PI / 180;
  const nextLat = Math.asin(Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(bearingRadians));
  const nextLng = lng + Math.atan2(Math.sin(bearingRadians) * Math.sin(angular) * Math.cos(lat), Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat));
  return { lat: nextLat * 180 / Math.PI, lng: ((nextLng * 180 / Math.PI + 540) % 360) - 180 };
}

const retrySeconds = raw => {
  if (!raw) return 60;
  const seconds = Number(raw);
  return Math.max(1, Math.ceil(Number.isFinite(seconds) ? seconds : (Date.parse(raw) - Date.now()) / 1000 || 60));
};

async function searchNearby(origin, key, publish) {
  // Sample four outer sectors, then filter every result against the true origin.
  const centers = [origin, ...Array.from({ length: 4 }, (_, i) => offset(origin, 100, i * Math.PI / 2))];
  const byId = new Map();
  let queryCount = 0, failedQueries = 0, hasMore = false;
  const snapshot = () => ({ places: [...byId.values()], queryCount, failedQueries, hasMore,
    radiusKm: DISCOVERY_RADIUS_KM, retryAfter: Math.max(0, Math.ceil((quotaReset - Date.now()) / 1000)) });
  for (const center of centers) {
    if (quotaReset > Date.now()) break;
    queryCount++;
    try {
      const { data, headers } = await axios.get("https://maps.googleapis.com/maps/api/place/nearbysearch/json", {
        params: { location: `${center.lat},${center.lng}`, radius: QUERY_RADIUS_M, type: "tourist_attraction", key },
        timeout: 8000,
      });
      if (["OVER_QUERY_LIMIT", "OVER_DAILY_LIMIT"].includes(data?.status)) {
        quotaReset = Date.now() + retrySeconds(headers?.["retry-after"]) * 1000;
        failedQueries++;
        break;
      }
      if (!["OK", "ZERO_RESULTS"].includes(data?.status)) {
        failedQueries++;
        if (data?.status === "REQUEST_DENIED") break;
        continue;
      }
      hasMore ||= Boolean(data.next_page_token);
      for (const place of data.results || []) {
        if (place?.place_id && !byId.has(place.place_id)) byId.set(place.place_id, place);
      }
      publish(snapshot());
    } catch (error) {
      failedQueries++;
      if (error.response?.status === 429) {
        quotaReset = Date.now() + retrySeconds(error.response.headers?.["retry-after"]) * 1000;
        break;
      }
    }
  }
  return snapshot();
}

async function discoverWithin150Km(origin, key, { authorize = async () => true, onProgress } = {}) {
  const cacheKey = `${origin.lat},${origin.lng}`;
  let entry = inFlight.get(cacheKey);
  if (!entry) {
    entry = { listeners: new Set(), latest: null };
    entry.pending = Promise.resolve().then(async () => {
      if (quotaReset <= Date.now() && !(await authorize())) return null;
      return searchNearby(origin, key, result => {
        entry.latest = result;
        for (const listener of entry.listeners) listener(result);
      });
    }).finally(() => inFlight.delete(cacheKey));
    inFlight.set(cacheKey, entry);
  }
  if (onProgress) {
    entry.listeners.add(onProgress);
    if (entry.latest) onProgress(entry.latest);
  }
  try { return await entry.pending; }
  finally { entry.listeners.delete(onProgress); }
}

module.exports = { discoverWithin150Km };
