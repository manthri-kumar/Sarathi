const express = require("express");
const router = express.Router();
const { providerRateLimit } = require("../middleware/providerRateLimit");

/* =========================
CACHE
========================= */

const cache = new Map();
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX = 5000;

function cacheGet(key) {
  const hit = cache.get(key);

  if (!hit) return undefined;

  if (hit.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }

  return hit.value;
}

function cacheSet(key, value) {
  if (cache.size >= MAX) {
    cache.delete(cache.keys().next().value);
  }

  cache.set(key, {
    value,
    expiresAt: Date.now() + TTL_MS,
  });
}

/* =========================
RATE LIMIT
========================= */

const hits = new Map();

const WINDOW = 5 * 60 * 1000;
const LIMIT = 60;

function rateLimited(ip) {
  const now = Date.now();

  const rec = hits.get(ip) || {
    count: 0,
    reset: now + WINDOW,
  };

  if (now > rec.reset) {
    rec.count = 0;
    rec.reset = now + WINDOW;
  }

  rec.count += 1;

  hits.set(ip, rec);

  return rec.count > LIMIT;
}

/* =========================
REVERSE GEOCODE
========================= */

router.get("/reverse", providerRateLimit("geocode-reverse", 60), async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
    return res.status(400).json({
      error: "lat and lng are required numbers",
    });
  }

  const keys=[...new Set([process.env.GOOGLE_GEO_KEY,process.env.GOOGLE_API_KEY].filter(Boolean))];
  if (!keys.length) return res.status(503).json({error:"Reverse geocoding is not configured"});

  const ip =
    req.headers["x-forwarded-for"]?.split(",")[0] ||
    req.ip;

  if (rateLimited(ip)) {
    return res.status(429).json({
      error: "Too many requests",
    });
  }

  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;

  const cached = cacheGet(key);

  if (cached) {
    return res.json(cached);
  }

  try {
    for (const providerKey of keys) {
      try {
      const url=new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("latlng",`${lat},${lng}`);
      url.searchParams.set("key",providerKey);
      const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
      const data=await response.json();
      if (response.ok && data.status==="OK" && Array.isArray(data.results) && data.results.length) {
        cacheSet(key,data);
        return res.json(data);
      }
      if (data.status==="ZERO_RESULTS") return res.json({status:"ZERO_RESULTS",results:[]});
      if (data.status!=="REQUEST_DENIED") break;
      } catch { continue; }
    }
    return res.status(502).json({error:"Reverse geocoding provider denied or could not resolve this request"});
  } catch (err) {
    console.error("[reverse] provider request failed");

    return res.status(502).json({
      error: "Reverse geocode failed",
    });
  }
});

/* =========================
CITY SEARCH SUGGESTIONS
========================= */

router.get("/suggest", providerRateLimit("geocode-suggest", 60), async (req, res) => {
  const q = req.query.q;

  if (!q || q.length < 2) {
    return res.json([]);
  }

  try {
    const url =
      "https://maps.googleapis.com/maps/api/place/autocomplete/json" +
      `?input=${encodeURIComponent(q)}` +
      `&types=(cities)` +
      `&key=${process.env.GOOGLE_GEO_KEY}`;

    const response = await fetch(url);

    const data = await response.json();

    const suggestions =
      data.predictions?.map((item) => ({
        placeId: item.place_id,
        description: item.description,
      })) || [];

    return res.json(suggestions);
  } catch (err) {
    console.error("[suggest] provider request failed");

    return res.status(500).json([]);
  }
});

/* =========================
PLACE DETAILS -> LAT LNG
(Uses placeId from autocomplete - PRODUCTION FIX)
Uses GOOGLE_PLACES_KEY (already confirmed working)
Avoids REQUEST_DENIED from Geocoding API
========================= */

router.get("/place-details", providerRateLimit("geocode-place-details", 60), async (req, res) => {
  const placeId = req.query.placeId;

  if (!placeId) {
    return res.status(400).json({
      error: "placeId required",
    });
  }

  if (!process.env.GOOGLE_PLACES_KEY) {
    return res.status(500).json({
      error: "GOOGLE_PLACES_KEY not configured",
    });
  }

  const ip =
    req.headers["x-forwarded-for"]?.split(",")[0] ||
    req.ip;

  if (rateLimited(ip)) {
    return res.status(429).json({
      error: "Too many requests",
    });
  }

  const key = `place-details-${placeId}`;

  const cached = cacheGet(key);

  if (cached) {
    return res.json(cached);
  }

  try {
    const url =
      "https://maps.googleapis.com/maps/api/place/details/json" +
      `?place_id=${encodeURIComponent(placeId)}` +
      `&fields=formatted_address,geometry,name` +
      `&key=${process.env.GOOGLE_PLACES_KEY}`;

    const response = await fetch(url);

    const data = await response.json();

    if (data.status !== "OK") {
      return res.status(400).json({
        error: "Place details not found",
        googleStatus: data.status,
        googleMessage: data.error_message || null,
      });
    }

    const result = data.result;

    const responseData = {
      city: result.formatted_address,
      lat: result.geometry.location.lat,
      lng: result.geometry.location.lng,
    };

    cacheSet(key, responseData);

    return res.json(responseData);

  } catch (err) {
    console.error("[place-details] provider request failed");

    return res.status(500).json({
      error: "Failed to get place details",
    });
  }
});

/* =========================
CITY -> LAT LNG (LEGACY)
Kept for backward compatibility
Note: Returns REQUEST_DENIED if GOOGLE_GEO_KEY lacks Geocoding permissions
Consider using /place-details endpoint with placeId instead
========================= */

router.get("/location", providerRateLimit("geocode-location", 60), async (req, res) => {
  const q = req.query.q;

  if (!q) {
    return res.status(400).json({
      error: "Query required",
    });
  }

  try {
    const url =
      "https://maps.googleapis.com/maps/api/geocode/json" +
      `?address=${encodeURIComponent(q)}` +
      `&key=${process.env.GOOGLE_GEO_KEY}`;

    const response = await fetch(url);

    const data = await response.json();

    if (
      data.status !== "OK" ||
      !data.results ||
      data.results.length === 0
    ) {
      return res.status(404).json({
        error: "Location not found",
        googleStatus: data.status,
        googleMessage: data.error_message || null,
      });
    }

    const result = data.results[0];

    return res.json({
      city: result.formatted_address,
      lat: result.geometry.location.lat,
      lng: result.geometry.location.lng,
    });

  } catch (err) {
    console.error("[location] provider request failed");

    return res.status(500).json({
      error: "Failed to resolve city",
    });
  }
});

module.exports = router;
