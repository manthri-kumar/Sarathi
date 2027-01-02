const { selectPlaces } = require("../services/discoveryClassification");
const { photoProxyUrl } = require("../services/placePhotoService");
const { discoverWithin150Km } = require("../services/nearbyDiscovery");
const { reserveProviderRequest } = require("../middleware/providerRateLimit");

const reserveDiscovery = async req => {
  const account = await reserveProviderRequest(req, "recommendation-search", 6);
  const global = account ? 0 : await reserveProviderRequest(req, "recommendation-search-global", 30,
    { global: true, windowMs: 24 * 60 * 60 * 1000 });
  if (account || global) throw Object.assign(new Error("Search budget exhausted"), {
    retryAfter: account || global, code: account ? "ACCOUNT_LIMIT" : "SERVICE_LIMIT",
  });
  return true;
};

const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_KEY || process.env.GOOGLE_API_KEY;
const getRecommendations = async (req, res) => {
  try {
    const { lat, lng } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({
        error: "Latitude and longitude required",
      });
    }
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ error: "Valid latitude and longitude required" });
    }

    if (!GOOGLE_API_KEY) {
      return res.status(500).json({
        error: "Recommendations unavailable",
      });
    }

    const origin = { lat: latitude, lng: longitude };
    const category = typeof req.query.category==="string" ? req.query.category : "";
    const serialize = discovery => ({
      recommendations: selectPlaces(discovery.places, category, origin, 12, 150)
      .map(({ place, distanceKm }) => {
        const placeLat =
          place.geometry?.location?.lat ?? null;

        const placeLng =
          place.geometry?.location?.lng ?? null;

        return {
          id: place.place_id,
          name: place.name,
          location:
            place.vicinity ||
            place.formatted_address ||
            "Address unavailable",

          photo:
            place.photos?.[0]?.photo_reference
              ? photoProxyUrl(place.photos[0].photo_reference, 800)
              : null,

          rating: Number.isFinite(place.rating) ? place.rating : null,

          reviews: Number.isFinite(place.user_ratings_total) ? place.user_ratings_total : null,

          lat: placeLat,
          lng: placeLng,

          distance: distanceKm,
          category: "Attraction",
        };
      }),
      coverage: { radiusKm: 150, queryCount: discovery.queryCount,
        failedQueries: discovery.failedQueries, moreProviderResults: discovery.hasMore,
        sampled: true, providerLimited: Boolean(discovery.retryAfter) },
    });
    const stream = req.query.stream === "1";
    const write = value => {
      if (res.destroyed || res.writableEnded) return;
      if (!res.headersSent) {
        res.set("Content-Type", "application/x-ndjson");
        res.set("Cache-Control", "no-store");
      }
      res.write(JSON.stringify(value) + "\n");
    };
    const discovery = await discoverWithin150Km(origin, GOOGLE_API_KEY, {
      authorize: () => reserveDiscovery(req),
      onProgress: stream ? result => {
        const payload = serialize(result);
        if (payload.recommendations.length) write(payload);
      } : undefined,
    });
    const unavailable = discovery.failedQueries === discovery.queryCount;
    const payload = serialize(discovery);
    console.info("[RECOMMENDATIONS]", { queries: discovery.queryCount, failed: discovery.failedQueries,
      cards: payload.recommendations.length, providerLimited: Boolean(discovery.retryAfter) });
    if (unavailable) {
      if (discovery.retryAfter) res.set("Retry-After", String(discovery.retryAfter));
      return res.status(discovery.retryAfter ? 429 : 503).json({
        error: "Place lookup unavailable.", code: discovery.retryAfter ? "PROVIDER_LIMIT" : "PROVIDER_UNAVAILABLE",
      });
    }
    if (stream) {
      write({ ...payload, done: true });
      return res.end();
    }
    return res.status(200).json(payload);
  } catch (error) {
    if (res.headersSent) {
      console.error("[RECOMMENDATIONS] Stream interrupted", error.name);
      return res.destroy();
    }
    if (error.retryAfter) {
      console.warn("[RECOMMENDATIONS]", error.code);
      res.set("Retry-After", String(error.retryAfter));
      return res.status(429).json({ error: "Search budget exhausted.", code: error.code });
    }
    console.error(
      "[RECOMMENDATIONS ERROR]",
      error.name
    );

    return res.status(500).json({
      error: "Failed to fetch recommendations",
    });
  }
};

module.exports = {
  getRecommendations,
};
