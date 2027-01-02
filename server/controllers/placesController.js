"use strict";

const axios = require("axios");
const { selectPlaces } = require("../services/discoveryClassification");
const { photoProxyUrl } = require("../services/placePhotoService");

const GOOGLE_KEY = process.env.GOOGLE_API_KEY;

/* ── helpers ─────────────────────────────────────────────────────── */

/**
 * Geocode a free-text city name to lat/lng via Google Geocoding API.
 * Returns { lat, lng } or null on failure.
 */
async function geocodeCity(city) {
  try {
    const { data } = await axios.get(
      "https://maps.googleapis.com/maps/api/geocode/json",
      { params: { address: city, key: GOOGLE_KEY }, timeout: 8000 }
    );
    if (data.status === "ZERO_RESULTS") return null;
    if (data.status !== "OK") throw new Error("geocoding provider unavailable");
    const loc = data.results?.[0]?.geometry?.location;
    return loc ? { lat: loc.lat, lng: loc.lng } : null;
  } catch (err) {
    console.error("[geocodeCity] provider unavailable");
    throw err;
  }
}

/**
 * Map a Google Places result to the shape the frontend expects.
 */
function mapPlace(p, origin = null) {
  // Build a photo URL if available
  const photoRef = p.photos?.[0]?.photo_reference;
  const image = photoProxyUrl(photoRef, 600);
  const photoCredits = (p.photos?.[0]?.html_attributions || []).flatMap(value => {
    if (typeof value !== "string") return [];
    const match = value.match(/^<a href="(https:\/\/[^"]+)">([^<]+)<\/a>$/i);
    if (!match) return [];
    try {
      const url = new URL(match[1]);
      return /(?:^|\.)google\.com$/.test(url.hostname) ? [{ url: url.href, name: match[2] }] : [];
    } catch { return []; }
  });

  // Derive category tags from Google types
  const TYPE_MAP = {
    beach:              "Beach",
    hindu_temple:       "Temple",
    mosque:             "Mosque",
    church:             "Church",
    museum:             "Museum",
    park:               "Nature",
    natural_feature:    "Nature",
    zoo:                "Nature",
    amusement_park:     "Adventure",
    aquarium:           "Nature",
    art_gallery:        "Heritage",
    stadium:            "Sports",
    shopping_mall:      "Shopping",
    restaurant:         "Food",
    cafe:               "Food",
    bar:                "Food",
    spa:                "Wellness",
    locality:           null,
    political:          null,
    point_of_interest:  null,
    establishment:      null,
  };

  const tags = [
    ...new Set(
      (p.types || [])
        .map((t) => TYPE_MAP[t])
        .filter(Boolean)
    ),
  ].slice(0, 3);

  if (!tags.length) tags.push("Attraction");

  return {
    id:          p.place_id,
    placeId:     p.place_id,
    name:        p.name,
    address:     p.formatted_address || p.vicinity || "",
    rating:      p.rating ?? null,
    reviewCount: p.user_ratings_total ?? null,
    openNow:     p.opening_hours?.open_now ?? null,
    openingPeriods:p.opening_hours?.periods || null, wheelchairAccessible:p.wheelchair_accessible_entrance ?? null,
    image,
    photoCredits,
    lat:         p.geometry?.location?.lat ?? null,
    lng:         p.geometry?.location?.lng ?? null,
    distanceKm:  origin && p.geometry?.location ? require("../services/discoveryClassification").distanceKm(origin, p.geometry.location) : null,
    tags,
    description: p.editorial_summary?.overview || null,
  };
}


exports.getNearbyPlaces = async (req, res) => {
  try {
    const { lat, lng, city, category } = req.query;
    const types = { places: "tourist_attraction", restaurants: "restaurant", hotels: "lodging" };
    if (category != null) {
      if (typeof category !== "string" || !Object.hasOwn(types, category)) {
        return res.status(400).json({ error: "Invalid category" });
      }
      let center;
      if (city != null) {
        if (typeof city !== "string" || !city.trim() || city.length > 100) return res.status(400).json({ error: "Invalid city" });
        center = await geocodeCity(city.trim());
        if (!center) return res.status(404).json({ error: "City not found" });
      } else {
        if ([lat, lng].some(value => typeof value !== "string" || !value.trim())) return res.status(400).json({ error: "Coordinates required" });
        center = { lat: Number(lat), lng: Number(lng) };
      }
      if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng) || Math.abs(center.lat) > 90 || Math.abs(center.lng) > 180) {
        return res.status(400).json({ error: "Invalid coordinates" });
      }
      const { data } = await axios.get("https://maps.googleapis.com/maps/api/place/nearbysearch/json", {
        params: { location: `${center.lat},${center.lng}`, radius: 30000, type: types[category], key: GOOGLE_KEY },
        timeout: 8000,
      });
      if (!["OK", "ZERO_RESULTS"].includes(data.status)) return res.status(502).json({ error: "Places provider unavailable" });
      return res.json({
        results: selectPlaces(data.results, category === "places" ? "" : category, center, 20, 30)
          .map(({ place }) => mapPlace(place, center)),
        partial: Boolean(data.next_page_token),
      });
    }

    const origin = { lat: Number(lat), lng: Number(lng) };
    if (lat == null || lng == null || !Number.isFinite(origin.lat) || !Number.isFinite(origin.lng) || Math.abs(origin.lat) > 90 || Math.abs(origin.lng) > 180) {
      return res.status(400).json({
        error: "Latitude and Longitude required",
      });
    }

    const radius = 30000;

    const [
      placesRes,
      restaurantsRes,
      hotelsRes,
    ] = await Promise.all([

      axios.get(
        "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
        {
          params: {
            location: `${lat},${lng}`,
            radius,
            type: "tourist_attraction",
            key: GOOGLE_KEY,
          },
          timeout: 10000,
        }
      ),

      axios.get(
        "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
        {
          params: {
            location: `${lat},${lng}`,
            radius,
            type: "restaurant",
            key: GOOGLE_KEY,
          },
          timeout: 10000,
        }
      ),

      axios.get(
        "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
        {
          params: {
            location: `${lat},${lng}`,
            radius,
            type: "lodging",
            key: GOOGLE_KEY,
          },
          timeout: 10000,
        }
      ),

      
    ]);

    if ([placesRes, restaurantsRes, hotelsRes].some(({ data }) => !["OK", "ZERO_RESULTS"].includes(data.status))) {
      return res.status(502).json({ error: "Places provider is temporarily unavailable" });
    }

    res.json({
      places: selectPlaces(placesRes.data.results, "", origin, 20, 30).map(({ place }) => mapPlace(place, origin)),
      restaurants: selectPlaces(restaurantsRes.data.results, "food", origin, 20, 30).map(({ place }) => mapPlace(place, origin)),
      hotels: selectPlaces(hotelsRes.data.results, "hotels", origin, 20, 30).map(({ place }) => mapPlace(place, origin)),
    });

  } catch (err) {
    console.error("[getNearbyPlaces] provider request failed", err.response?.status || "");

    res.status(500).json({
      error: "Failed to fetch nearby places",
    });
  }
};


/* ────────────────────────────────────────────────────────────────── */

/**
 * GET /api/places/search?city=vizag&category=beach&limit=12
 *
 * Strategy:
 *   1. Geocode the city to get lat/lng
 *   2. Run a nearbysearch for "tourist attraction" (or the requested category)
 *   3. If < 4 results, supplement with a textsearch
 *   4. Deduplicate, map, and return
 *
 * NO mock data. NO Kashmir fallback. Only real results.
 */
exports.searchPlaces = async (req, res) => {
  if (typeof req.query.city!=="string" || req.query.city.length>120 ||
      (req.query.category!=null && typeof req.query.category!=="string")) return res.status(400).json({error:"Enter a city and category."});
  const city     = (req.query.city     || "").trim();
  const category = (req.query.category || "").trim().toLowerCase();
  const limit    = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 20);

  if (!city) {
    return res.status(400).json({ error: "city query param is required" });
  }

  if (!GOOGLE_KEY) {
    console.error("[searchPlaces] GOOGLE_API_KEY not set");
    return res.status(500).json({ error: "Places API not configured" });
  }


  try {
    /* Step 1 — geocode the city ---------------------------------- */
    const coords = await geocodeCity(city);
    if (!coords) {
      return res.status(404).json({ error: `Could not locate "${city}"` });
    }


    /* Step 2 — nearby tourist attractions ----------------------- */
    // Map user-friendly category filters to Google Places keywords
    const CATEGORY_KEYWORD = {
      beach:     "beach",
      mountains: "hill station",
      heritage:  "heritage monument",
      adventure: "adventure park",
      nature:    "park nature reserve",
      food:      "restaurant street food",
      shopping:  "shopping mall market",
      family:    "tourist attraction",
      spiritual: "temple shrine pilgrimage",
      temple:    "hindu temple",
      museum:    "museum",
    };

    const keyword = CATEGORY_KEYWORD[category] || "tourist attraction";

    const nearbyRes = await axios.get(
      "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
      {
        params: {
          location: `${coords.lat},${coords.lng}`,
          radius:   50000,          // 50 km radius
          keyword,
          rankby:   "prominence",
          key:      GOOGLE_KEY,
        },
        timeout: 10000,
      }
    );

    if (!["OK", "ZERO_RESULTS"].includes(nearbyRes.data.status)) {
      return res.status(502).json({ error: "Places provider is temporarily unavailable" });
    }

    let results = nearbyRes.data.results || [];


    /* Step 3 — supplement with text search if needed ------------ */
    if (selectPlaces(results, category, coords, 20).length < 4) {
      const query = category
        ? `${keyword} in ${city}`
        : `top tourist places in ${city}`;

      const textRes = await axios.get(
        "https://maps.googleapis.com/maps/api/place/textsearch/json",
        {
          params: { query, key: GOOGLE_KEY },
          timeout: 10000,
        }
      );

      if (!["OK", "ZERO_RESULTS"].includes(textRes.data.status)) {
        return res.status(502).json({ error: "Places provider is temporarily unavailable" });
      }

      const textResults = textRes.data.results || [];


      // Merge, deduplicating by place_id
      const seen = new Set(results.map((r) => r.place_id));
      for (const r of textResults) {
        if (!seen.has(r.place_id)) {
          results.push(r);
          seen.add(r.place_id);
        }
      }
    }

    /* Step 4 — filter, sort, map, return ----------------------- */
    const places = selectPlaces(results, category, coords, limit).map(({ place }) => mapPlace(place, coords));

    return res.json(places);

  } catch (err) {
    console.error("[searchPlaces] error:", err.name);
    return res.status(502).json({ error: "Places provider is unavailable. Check again later." });
  }
};

/**
 * GET /api/places/details/:placeId
 *
 * Returns rich place details for the place details modal.
 * Fetches: name, address, rating, reviews, photos, opening_hours,
 *          editorial summary, website, phone, geometry.
 */
exports.getPlaceDetails = async (req, res) => {
  const { placeId } = req.params;

  if (!placeId) return res.status(400).json({ error: "placeId required" });
  if (!GOOGLE_KEY) return res.status(500).json({ error: "Places API not configured" });

  try {
    const { data } = await axios.get(
      "https://maps.googleapis.com/maps/api/place/details/json",
      {
        params: {
          place_id: placeId,
          fields: [
            "place_id", "name", "formatted_address", "geometry",
            "rating", "user_ratings_total", "reviews",
            "photos", "opening_hours", "editorial_summary",
            "website", "formatted_phone_number", "types",
            "price_level",
          ].join(","),
          key: GOOGLE_KEY,
        },
        timeout: 10000,
      }
    );

    const p = data.result;
    if (!p) return res.status(404).json({ error: "Place not found" });

    // Build all photo URLs (up to 10)
    const photos = (p.photos || []).slice(0, 10).map((ph) =>
      photoProxyUrl(ph.photo_reference, 800)
    ).filter(Boolean);


    const TYPE_MAP = {
      beach:"Beach",hindu_temple:"Temple",mosque:"Mosque",church:"Church",
      museum:"Museum",park:"Nature",natural_feature:"Nature",
      amusement_park:"Adventure",art_gallery:"Heritage",
      shopping_mall:"Shopping",restaurant:"Food",
    };

    const tags = [...new Set((p.types||[]).map(t=>TYPE_MAP[t]).filter(Boolean))].slice(0,4);
    if (!tags.length) tags.push("Place");

    const detail = {
      id:           p.place_id,
      placeId:      p.place_id,
      name:         p.name,
      address:      p.formatted_address || "",
      rating:       p.rating ?? null,
      reviewCount:  p.user_ratings_total ?? null,
      reviews:      (p.reviews || []).slice(0, 5).map((r) => ({
        author: r.author_name,
        rating: r.rating,
        text:   r.text,
        time:   r.relative_time_description,
      })),
      photos,
      image:        photos[0],
      openNow:      p.opening_hours?.open_now ?? null,
      hours:        p.opening_hours?.weekday_text || [],
      openingPeriods: p.opening_hours?.periods || null,
      lat:          p.geometry?.location?.lat ?? null,
      lng:          p.geometry?.location?.lng ?? null,
      website:      p.website || null,
      phone:        p.formatted_phone_number || null,
      description:  p.editorial_summary?.overview || null,
      tags,
      // Curated metadata (enriched client-side from AI or known data)
      bestTime:     null,
      timeRequired: null,
      entryFee:     null,
    };

    return res.json(detail);
  } catch (err) {
    console.error("[getPlaceDetails] error:", err.name);
    return res.status(500).json({ error: "Failed to fetch place details." });
  }
};
