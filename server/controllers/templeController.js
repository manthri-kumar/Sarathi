"use strict";

/**
 * Sarathi Temple Controller
 * ─────────────────────────
 * Temple knowledge depends ONLY on the selected temple (name/address/coords
 * from Google Places) — never on the user's browser location. User location
 * is used solely by nearby-services.
 *
 * Profiles and guide replies use the same Place ID and reviewed source passages.
 */

const axios    = require("axios");
const { searchTempleVideos }               = require("../services/youtubeService");
const { buildTimeline } = require("../services/templeTimeline");
const { policyFor, present } = require("../services/research/heritageGuide");
const { research }                         = require("../services/researchService");
const { resolveTempleIdentity }            = require("../services/research/templeIdentity");
const { matchesNamedTemple }               = require("../services/templeSearchFilter");
const { makeSuggestions } = require("../services/ChatSuggestionService");
const { requestSignal, setChatLanguage } = require("../services/ChatRequestContext");
const { languageFor } = require("../services/ChatLanguageService");
const chatTransport = require("../services/ChatTransport");
const { photoProxyUrl }                    = require("../services/placePhotoService");

const GOOGLE_PLACES_KEY = process.env.GOOGLE_PLACES_KEY || process.env.GOOGLE_API_KEY;
const PLACES_BASE       = "https://maps.googleapis.com/maps/api/place";

/* ── Shape helper ────────────────────────────────────────────── */
const shapePlace = (place) => ({
  id:           place.place_id,
  name:         place.name,
  address:      place.formatted_address || place.vicinity || null,
  rating:       place.rating            || null,
  totalRatings: place.user_ratings_total ?? null,
  lat:          place.geometry?.location?.lat ?? null,
  lng:          place.geometry?.location?.lng ?? null,
  photo:        place.photos?.[0]?.photo_reference
    ? photoProxyUrl(place.photos[0].photo_reference, 800)
    : null,
  openNow: place.opening_hours?.open_now ?? null,
  types:   place.types || [],
});


const getNearbyTemples = async (req, res) => {
  const { lat, lng, radius = 10000 } = req.query;
  if (!lat || !lng)       return res.status(400).json({ error: "lat and lng required" });
  if (!GOOGLE_PLACES_KEY) return res.status(500).json({ error: "API key not configured" });

  try {
    const response = await axios.get(`${PLACES_BASE}/nearbysearch/json`, {
      timeout:8000, maxRedirects:0,
      params: { location: `${lat},${lng}`, radius: Number(radius), keyword: "temple", type: "hindu_temple", key: GOOGLE_PLACES_KEY },
    });

    const { status, results = [], next_page_token } = response.data;

    if (status === "REQUEST_DENIED")   return res.status(403).json({ error: "Place lookup unavailable." });
    if (status === "OVER_QUERY_LIMIT") return res.status(429).json({ error: "Quota exceeded" });
    if (status === "ZERO_RESULTS")     return res.json({ temples: [], nextPageToken: null });
    if (status !== "OK")               return res.status(500).json({ error: `Places API: ${status}` });

    return res.json({ temples: results.map(shapePlace), nextPageToken: next_page_token || null });
  } catch (err) {
    console.error("[TEMPLE] Error:", err.name);
    return res.status(500).json({ error: "Failed to fetch temples" });
  }
};

/* ── SEARCH TEMPLES ──────────────────────────────────────────────
   Case 1: "Tirupati" (a place) → temples inside that place.
   Case 2: "Venkateswara Temple" (a name) → matching temples across India.
   Runs BOTH "temples in <query>" and "<query> temple" textsearches, then
   merges + de-dupes. User location is intentionally NOT used. */
const searchTemples = async (req, res) => {
  const { query } = req.query;
  if (typeof query !== "string" || !query.trim() || query.length>180) return res.status(400).json({ error: "query required" });

  if (!GOOGLE_PLACES_KEY) return res.status(503).json({error:"Place lookup unavailable."});
  const runTextSearch = async (q) => {
    try {
      const r = await axios.get(`${PLACES_BASE}/textsearch/json`, {
        timeout:8000, maxRedirects:0,
        params: { query: q, key: GOOGLE_PLACES_KEY },
      });
      if (r.data.status === "REQUEST_DENIED") {
        console.error("[SEARCH] REQUEST_DENIED");
        return [];
      }
      return r.data.results || [];
    } catch (e) {
      console.error("[SEARCH] request failed",e.code);
      return [];
    }
  };

  try {
    const [asName, asPlace] = await Promise.all([
      runTextSearch(`${query} temple`),       // Case 2: name → matches across India
      runTextSearch(`temples in ${query}`),    // Case 1: place → temples inside the place
    ]);

    const seen = new Set();
    const merged = [];
    for (const place of [...asName, ...asPlace]) {   // name matches first (more specific)
      if (seen.has(place.place_id)) continue;
      seen.add(place.place_id);
      const isTemple =
        (place.types || []).some((t) => /temple|hindu/i.test(t)) ||
        /temple|mandir|kovil|devasthanam/i.test(place.name || "");
      if (isTemple && matchesNamedTemple(query, place.name)) merged.push(shapePlace(place));
    }

    return res.json({ temples: merged.slice(0, 20) });
  } catch (err) {
    console.error("[SEARCH] Error:", err.name);
    return res.status(500).json({ error: "Search failed" });
  }
};

/* ── GET TEMPLE DETAILS ──────────────────────────────────────── */
const getTempleDetails = async (req, res) => {
  const { placeId } = req.params;
  if (!placeId) return res.status(400).json({ error: "placeId required" });

  try {
    if (!GOOGLE_PLACES_KEY) return res.status(503).json({error:"Place information unavailable."});
    const response = await axios.get(`${PLACES_BASE}/details/json`, {
      timeout:8000, maxRedirects:0,
      params: {
        place_id: placeId,
        fields:   "place_id,name,rating,formatted_address,formatted_phone_number,website,opening_hours,photos,geometry,user_ratings_total,url,reviews,types",
        key:      GOOGLE_PLACES_KEY,
      },
    });

    const { status, result: place } = response.data;

    if (status === "REQUEST_DENIED") return res.status(403).json({ error: "Places request denied" });
    if (!place)                      return res.status(404).json({ error: "Temple not found" });

    if ((place.place_id && place.place_id !== placeId) ||
        !place.types?.some(type => ["hindu_temple","place_of_worship"].includes(type))) {
      return res.status(404).json({error:"Temple identity could not be confirmed."});
    }
    const photos = (place.photos || []).slice(0, 10).map(
      (p) => photoProxyUrl(p.photo_reference, 1200)
    ).filter(Boolean);

    return res.json({
      temple: {
        id:           placeId,
        name:         place.name,
        address:      place.formatted_address,
        phone:        place.formatted_phone_number || null,
        website:      /^https:\/\//i.test(place.website) ? place.website : null,
        rating:       place.rating                 || null,
        totalRatings: place.user_ratings_total     ?? null,
        lat:          place.geometry?.location?.lat ?? null,
        lng:          place.geometry?.location?.lng ?? null,
        openingHours: place.opening_hours?.weekday_text || [],
        openNow:      place.opening_hours?.open_now     ?? null,
        photos,
        mapsUrl: /^https:\/\//i.test(place.url) ? place.url : null,
        types:   place.types || [],
        reviews: (place.reviews || []).slice(0, 5).map((r) => ({
          author: r.author_name, rating: r.rating, text: r.text,
          time: r.relative_time_description, profilePhoto: r.profile_photo_url || null,
        })),
      },
    });
  } catch (err) {
    console.error("[DETAILS] Error:", err.name);
    return res.status(500).json({ error: "Failed to fetch details" });
  }
};

/* ── GET ENRICHED DATA ───────────────────────────────────────── */
const getEnrichedTemple = async (req, res) => {
  try {
    const identity = await resolveTempleIdentity(req.query.placeId, { signal: requestSignal() });
    const policy = { ...policyFor(identity,"history","en"), profile:true };
    const result = await research("History, architecture, deity, festivals, rituals and tradition", policy);
    if (requestSignal()?.aborted) return;
    const section = topics => {
      const claims = result.claims.filter(c => topics.includes(c.topic));
      const ids = new Set(claims.flatMap(c => c.supportingSourceIds));
      return { content:claims.map(c => c.text).join("\n\n"),
        sources:result.sources.filter(doc=>ids.has(doc.sourceId)).map(doc=>doc.url) };
    };
    return res.json({
      placeId:identity.placeId,
      timeline:result.claims.filter(c => c.topic === "history" && !c.uncertainty)
        .flatMap(c => (buildTimeline([c]) || []).map(event => ({...event,description:c.text,supportingSourceIds:c.supportingSourceIds})))
        .sort((a,b)=>parseInt(a.title,10)-parseInt(b.title,10)),
      overview:{}, darshan:{}, travel:{}, spiritualPurposes:[],
      history:section(["history","architecture","inscription","significance","deity","legend","disputed"]),
      festivals:section(["festival"]),rituals:section(["ritual"]), evidence:result,
    });
  } catch (error) {
    if (!requestSignal()?.aborted) return res.status(error instanceof RangeError ? 400 : 503)
      .json({error:"Temple identity or source information is unavailable."});
  }
};

/* ── GET VIDEOS ──────────────────────────────────────────────── */
const getTempleVideos = async (req, res) => {
  const { name } = req.query;
  if (!name) return res.status(400).json({ error: "name required" });
  try {
    const videos = await searchTempleVideos(name);
    return res.json({ videos });
  } catch (err) {
    console.error("[VIDEOS] Error:", err.name);
    return res.status(500).json({ error: "Videos fetch failed" });
  }
};

/* ── GET NEARBY SERVICES (user location is OK here) ──────────── */
const getNearbyServicePlaces = async (req, res) => {
  const { lat, lng } = req.query;
  if (!lat || !lng) return res.status(400).json({ error: "lat and lng required" });

  const fetchType = async (type, keyword) => {
    try {
      const r = await axios.get(`${PLACES_BASE}/nearbysearch/json`, {
        timeout:8000, maxRedirects:0,
        params: { location: `${lat},${lng}`, radius: 2000, type, keyword, key: GOOGLE_PLACES_KEY },
      });
      return (r.data.results || []).slice(0, 4).map((p) => ({
        id: p.place_id, name: p.name, address: p.vicinity, rating: p.rating || null,
        lat: p.geometry?.location?.lat, lng: p.geometry?.location?.lng,
        photo: p.photos?.[0]?.photo_reference
          ? photoProxyUrl(p.photos[0].photo_reference, 400)
          : null,
        mapsUrl: `https://www.google.com/maps/place/?q=place_id:${p.place_id}`,
      }));
    } catch {
      return [];
    }
  };

  const [hotels, restaurants, parking, attractions] = await Promise.all([
    fetchType("lodging", "hotel"),
    fetchType("restaurant", "restaurant"),
    fetchType("parking", "parking"),
    fetchType("tourist_attraction","tourist attraction"),
  ]);

  return res.json({ hotels, restaurants, parking, attractions });
};

/* ══════════════════════════════════════════════════════════════
 * TEMPLE CHAT
 * ══════════════════════════════════════════════════════════════*/
const templeChat = async (req, res) => {
  const { message, placeId } = req.body || {};
  if (typeof message !== "string" || !message.trim() || message.length > 1000) {
    return res.status(400).json({ error: "Enter a message of 1–1000 characters." });
  }
  const output = chatTransport(req, res);
  const language = languageFor(message, ["hi", "te"].includes(req.body.language) ? req.body.language : "en");
  setChatLanguage(language);
  let identity;
  try { identity = await resolveTempleIdentity(placeId, {signal:requestSignal()}); }
  catch (error) {
    return res.status(error instanceof RangeError ? 400 : 503).json({ error: "Selected temple could not be verified by Place ID" });
  }
  const templeName = identity.name;

  const send = (payload) => output.send({ ...payload, language, followUps: makeSuggestions({
    query: message, session: { activePlace: templeName, activePlaceType: "temple", language }, response: payload,
  }) });
  if (requestSignal()?.aborted) return;
  const researched = await research(message.trim(), policyFor(identity,message,language)).catch(() => null);
  if (requestSignal()?.aborted) return;
  const { reply, research: evidence } = present(researched, language);
  return send({ reply, research: evidence });
};

module.exports = {
  getNearbyTemples,
  searchTemples,
  getTempleDetails,
  getEnrichedTemple,
  getTempleVideos,
  getNearbyServicePlaces,
  templeChat,
};
