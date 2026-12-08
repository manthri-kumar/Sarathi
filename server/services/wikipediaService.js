"use strict";

/**
 * Sarathi Wikipedia Service — Temple-Aware, Locality-Resolved, Image-Enabled
 * ──────────────────────────────────────────────────────────────────────────
 * Resolution: temple pages get a large bonus, geography a large penalty; a
 * temple-classified candidate matching the address locality is accepted even
 * at name-similarity 0. Coordinates are a bonus, never a veto.
 *
 * Images: getTempleWikiData now also returns { image } — the page's lead
 * image (pageimages original), preferring Wikimedia Commons. getWikiImages
 * returns a gallery of article images for the section-level enhancement.
 *
 * getTempleWikiData(templeName, locationCtx) → { title, url, extract, image } | null
 */

const axios = require("axios");

const WIKI_HEADERS = {
  "User-Agent": "Sarathi/1.0 (https://sarathi-xi.vercel.app; contact: mr.kumarmanthri@gmail.com)",
  "Accept": "application/json",
  "Accept-Language": "en",
};

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const CONFIDENCE_THRESHOLD = 70;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const wikiCache = new Map();

const getCached = (k) => {
  const e = wikiCache.get(k);
  if (!e) return null;
  if (Date.now() > e.expiry) { wikiCache.delete(k); return null; }
  return e.data;
};
const setCache = (k, data) => wikiCache.set(k, { data, expiry: Date.now() + CACHE_TTL_MS });

/* ── Normalisation ───────────────────────────────────────────── */
const norm = (s = "") =>
  s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

const STOPWORDS = new Set([
  "sri", "shri", "sree", "temple", "templ", "swamy", "swami", "vari",
  "devasthanam", "devasthanams", "mandir", "kovil", "koil", "hindu",
  "the", "of", "and", "lord", "urban", "rural",
]);

const significantTokens = (s = "") =>
  norm(s).split(" ").filter((t) => t.length > 2 && !STOPWORDS.has(t));

const tokenOverlap = (a, b) => {
  const ta = new Set(significantTokens(a));
  const tb = new Set(significantTokens(b));
  if (!ta.size) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  return hit / ta.size;
};

/* ── Parse location from Google Places ───────────────────────── */
const parseLocation = (locationCtx = {}) => {
  const { address = "", city = "", district = "", state = "", lat = null, lng = null } = locationCtx;
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  const guessCity = city || parts[parts.length - 3] || "";
  const guessState = state || (parts[parts.length - 2] || "").replace(/\d+/g, "").trim();
  return {
    city:      norm(guessCity),
    district:  norm(district),
    state:     norm(guessState),
    rawTokens: significantTokens(address),
    lat, lng,
  };
};

/* ── Entity-type classification — temple vs. geography ─────────── */
const TEMPLE_TITLE_RE = /\b(temple|mandir|devasthanam|devasthanams|shrine|math|matha|pagoda|kovil|koil|gudi|kshetram|church|mosque|cathedral|masjid|dargah)\b/i;
const GEO_TITLE_RE = /\b(hill|hills|hill range|range|mountain|mount|village|town|city|district|mandal|taluk|tehsil|tourism|tourist|river|forest|reserve|lake|road|highway|neighbourhood|neighborhood|valley|plateau|peak|beach|falls|dam|reservoir|junction|railway station|assembly|constituency)\b/i;

const classifyEntity = (title) => {
  const t = title.toLowerCase();
  if (TEMPLE_TITLE_RE.test(t)) return "temple";
  if (GEO_TITLE_RE.test(t)) return "geography";
  return "neutral";
};

/* ── Locality-first + temple-qualified search variants ─────────── */
const buildSearchVariants = (templeName, loc) => {
  const variants = [];
  const raw = templeName.trim();
  const noParens = raw.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

  const core = noParens
    .replace(/\b(sri|shri|sree)\b/gi, "")
    .replace(TEMPLE_TITLE_RE, "")
    .replace(/\s+/g, " ")
    .trim() || noParens;

  const locality = loc.rawTokens.find((t) => t.length > 3 && t !== loc.state) || "";
  const localityRaw = locality ? titleCase(locality) : "";
  const cityRaw = loc.city ? titleCase(loc.city) : "";
  const stateRaw = loc.state ? titleCase(loc.state) : "";

  if (localityRaw) {
    variants.push(`${localityRaw} Temple`);
    variants.push(`${localityRaw} temple ${stateRaw}`.trim());
  }
  if (cityRaw && cityRaw !== localityRaw) variants.push(`${cityRaw} Temple`);

  variants.push(`${core} temple`);
  variants.push(`Sri ${core} temple`);
  variants.push(`${core} devasthanam`);
  variants.push(`${core} mandir`);
  variants.push(`${core} shrine`);
  if (localityRaw && localityRaw.toLowerCase() !== core.toLowerCase())
    variants.push(`${core} temple ${localityRaw}`);
  if (cityRaw) variants.push(`${core} temple ${cityRaw}`);

  if (localityRaw) variants.push(`${noParens} ${localityRaw}`);
  if (cityRaw) variants.push(`${noParens} ${cityRaw}`);
  if (stateRaw) variants.push(`${noParens} ${stateRaw}`);
  variants.push(noParens);
  variants.push(raw);

  return [...new Set(variants.map((v) => v.trim()).filter(Boolean))];
};

/* ── Confidence scoring — entity-type-aware ───────────────────── */
const scoreCandidate = (candidate, templeName, loc) => {
  const nhay = norm(`${candidate.title} ${candidate.snippet || ""}`);
  let score = 0;
  const breakdown = {};

  const nameSim = tokenOverlap(templeName, candidate.title);
  breakdown.name = Math.round(nameSim * 50);
  score += breakdown.name;

  let cityHit = loc.city && nhay.includes(loc.city);
  if (!cityHit) cityHit = loc.rawTokens.some((t) => t.length > 4 && t !== loc.state && nhay.includes(t));
  breakdown.city = cityHit ? 20 : 0;
  score += breakdown.city;

  breakdown.district = loc.district && nhay.includes(loc.district) ? 10 : 0;
  score += breakdown.district;

  breakdown.state = loc.state && nhay.includes(loc.state) ? 10 : 0;
  score += breakdown.state;

  const entity = classifyEntity(candidate.title);
  if (entity === "temple") breakdown.type = 50;
  else if (entity === "geography") breakdown.type = -55;
  else breakdown.type = 0;
  score += breakdown.type;

  breakdown.coord = 0;
  return { score, breakdown, nameSim, entity };
};

/* ── Hard veto: a famous DIFFERENT place ─────────────────────── */
const KNOWN_PLACE_RE = /\b(kanipakam|tirupati|tirumala|dwaraka|madurai|varanasi|kashi|rameswaram|sabarimala|guruvayur|srisailam|kanchipuram|thanjavur|chidambaram|puri|somnath|dwarka|ujjain|trimbak|nashik|shirdi)\b/i;

const hasConflictingPlace = (candidate, loc, templeName) => {
  const hay = norm(`${candidate.title} ${candidate.snippet || ""}`);
  const m = hay.match(KNOWN_PLACE_RE);
  if (!m) return false;
  const named = m[0].toLowerCase();
  if (loc.city && loc.city.includes(named)) return false;
  if (loc.district && loc.district.includes(named)) return false;
  if (loc.state && loc.state.includes(named)) return false;
  if (loc.rawTokens.includes(named)) return false;
  if (norm(templeName).includes(named)) return false;
  return true;
};

const searchCandidates = async (query) => {
  try {
    console.log(`[WIKI] Searching: "${query}"`);
    const res = await axios.get(WIKI_API, {
      params: { action: "query", list: "search", srsearch: query, srlimit: 8, format: "json" },
      headers: WIKI_HEADERS, timeout: 10000,
    });
    return res.data?.query?.search || [];
  } catch (err) {
    console.warn(`[WIKI] Search failed for "${query}": ${err.response?.status || err.message}`);
    return [];
  }
};

const coordDistanceKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const fetchCoordBonus = async (title, loc) => {
  if (!loc.lat || !loc.lng) return 0;
  try {
    const res = await axios.get(WIKI_API, {
      params: { action: "query", prop: "coordinates", titles: title, format: "json" },
      headers: WIKI_HEADERS, timeout: 8000,
    });
    const page = Object.values(res.data?.query?.pages || {})[0];
    const c = page?.coordinates?.[0];
    if (!c) return 0;
    const dist = coordDistanceKm(loc.lat, loc.lng, c.lat, c.lon);
    console.log(`[WIKI] Coord distance for "${title}": ${dist.toFixed(1)} km`);
    return dist <= 25 ? 15 : (dist <= 75 ? 8 : 0);
  } catch {
    return 0;
  }
};

/* ── Lead image (pageimages original) for a resolved title ─────── */
const fetchLeadImage = async (pageTitle) => {
  if (!pageTitle) return null;
  const cacheKey = `image:${pageTitle.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached;

  try {
    const res = await axios.get(WIKI_API, {
      params: {
        action: "query", prop: "pageimages", piprop: "original|thumbnail",
        pithumbsize: 1200, titles: pageTitle, redirects: 1, format: "json",
      },
      headers: WIKI_HEADERS, timeout: 10000,
    });
    const page = Object.values(res.data?.query?.pages || {})[0];
    const url = page?.original?.source || page?.thumbnail?.source || null;
    setCache(cacheKey, url);
    return url;
  } catch (err) {
    console.warn(`[WIKI] Lead image failed for "${pageTitle}": ${err.response?.status || err.message}`);
    setCache(cacheKey, null);
    return null;
  }
};

/* ── Article image gallery — Wikimedia Commons, filtered ───────── */
const IMG_BLOCK_RE = /(commons-logo|wikimedia|edit-icon|ambox|question_book|red_x|padlock|symbol|flag_of|\.svg$|icon|map_of|locator|OOjs)/i;

const getWikiImages = async (pageTitle) => {
  if (!pageTitle) return [];
  const cacheKey = `gallery:${pageTitle.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached;

  try {
    // 1. List image file titles on the page.
    const listRes = await axios.get(WIKI_API, {
      params: {
        action: "query", prop: "images", imlimit: 20,
        titles: pageTitle, redirects: 1, format: "json",
      },
      headers: WIKI_HEADERS, timeout: 10000,
    });
    const page = Object.values(listRes.data?.query?.pages || {})[0];
    const files = (page?.images || [])
      .map((i) => i.title)
      .filter((t) => /\.(jpe?g|png)$/i.test(t) && !IMG_BLOCK_RE.test(t))
      .slice(0, 8);

    if (!files.length) { setCache(cacheKey, []); return []; }

    // 2. Resolve each file title to a Commons URL.
    const infoRes = await axios.get(WIKI_API, {
      params: {
        action: "query", prop: "imageinfo", iiprop: "url|extmetadata",
        iiurlwidth: 1000, titles: files.join("|"), format: "json",
      },
      headers: WIKI_HEADERS, timeout: 12000,
    });
    const pages = infoRes.data?.query?.pages || {};
    const gallery = [];
    for (const p of Object.values(pages)) {
      const info = p?.imageinfo?.[0];
      if (!info?.url) continue;
      if (IMG_BLOCK_RE.test(info.url)) continue;
      gallery.push({
        url: info.thumburl || info.url,
        credit: info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, "").trim() || "Wikimedia Commons",
        license: info.extmetadata?.LicenseShortName?.value || "",
      });
    }
    setCache(cacheKey, gallery);
    return gallery;
  } catch (err) {
    console.warn(`[WIKI] Gallery failed for "${pageTitle}": ${err.response?.status || err.message}`);
    setCache(cacheKey, []);
    return [];
  }
};

const fetchExtract = async (pageTitle) => {
  const res = await axios.get(WIKI_API, {
    params: {
      action: "query", prop: "extracts|info", exlimit: 1, explaintext: 1,
      exsectionformat: "plain", titles: pageTitle, inprop: "url", redirects: 1, format: "json",
    },
    headers: WIKI_HEADERS, timeout: 15000,
  });
  const page = Object.values(res.data?.query?.pages || {})[0];
  if (!page || page.missing !== undefined || !page.extract) return null;
  return {
    title: page.title,
    extract: page.extract,
    url: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle)}`,
  };
};

const getSectionedExtract = async (pageTitle) => {
  if (!pageTitle) return null;
  const cacheKey = `sectioned:${pageTitle.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) {
    console.log(`[WIKI] Sectioned cache hit for "${pageTitle}"`);
    return cached;
  }
  try {
    const res = await axios.get(WIKI_API, {
      params: {
        action: "query", prop: "extracts|info", explaintext: 1,
        exsectionformat: "wiki", titles: pageTitle, inprop: "url", redirects: 1, format: "json",
      },
      headers: WIKI_HEADERS, timeout: 15000,
    });
    const page = Object.values(res.data?.query?.pages || {})[0];
    if (!page || page.missing !== undefined || !page.extract) {
      setCache(cacheKey, null);
      return null;
    }
    const data = {
      title: page.title,
      extract: page.extract,
      url: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle)}`,
    };
    setCache(cacheKey, data);
    return data;
  } catch (err) {
    console.warn(`[WIKI] Sectioned extract failed for "${pageTitle}": ${err.response?.status || err.message}`);
    return null;
  }
};

/* ── MAIN ────────────────────────────────────────────────────── */
const getTempleWikiData = async (templeName, locationCtx = {}) => {
  if (!templeName?.trim()) return null;
  if (typeof locationCtx === "string") locationCtx = { address: locationCtx };

  const loc = parseLocation(locationCtx);
  const cacheKey = `temple:${norm(templeName)}|${loc.city}|${loc.state}`;
  const cached = getCached(cacheKey);
  if (cached !== null) {
    console.log(`[WIKI] Cache hit for "${templeName}" (${loc.city})`);
    return cached;
  }

  console.log(`[WIKI] ── Lookup: "${templeName}" | city="${loc.city}" state="${loc.state}" coords=${loc.lat},${loc.lng} ──`);

  const variants = buildSearchVariants(templeName, loc);
  const candidateMap = new Map();
  for (const q of variants) {
    const hits = await searchCandidates(q);
    for (const h of hits) if (!candidateMap.has(h.title)) candidateMap.set(h.title, h);
    if (candidateMap.size >= 14) break;
  }

  if (!candidateMap.size) {
    console.log("[WIKI] No candidates → null");
    setCache(cacheKey, null);
    return null;
  }

  let best = null;
  for (const cand of candidateMap.values()) {
    if (hasConflictingPlace(cand, loc, templeName)) {
      console.log(`[WIKI] ✗ REJECT "${cand.title}" — different place`);
      continue;
    }
    const { score, breakdown, nameSim, entity } = scoreCandidate(cand, templeName, loc);
    const coordBonus = await fetchCoordBonus(cand.title, loc);
    const total = score + coordBonus;

    const nhay = norm(`${cand.title} ${cand.snippet || ""}`);
    const localityMatch = loc.rawTokens.some((t) => t.length > 4 && t !== loc.state && nhay.includes(t));

    console.log(`[WIKI] candidate "${cand.title}" [${entity}] → ${total} (name:${breakdown.name} city:${breakdown.city} dist:${breakdown.district} state:${breakdown.state} type:${breakdown.type} coord:${coordBonus} locality:${localityMatch})`);

    // A broad district/locality match is not enough to identify a named
    // temple. Without this minimum name-overlap requirement, a different
    // famous temple in the same district can outrank the requested place and
    // leak unrelated history into Temple Chat.
    const gatePass = nameSim >= (entity === "temple" ? 0.12 : 0.34);

    if (!gatePass) {
      console.log(`[WIKI]   ↳ gate failed (sim ${(nameSim * 100).toFixed(0)}%, locality ${localityMatch})`);
      continue;
    }
    if (!best || total > best.total) best = { cand, total };
  }

  if (!best || best.total < CONFIDENCE_THRESHOLD) {
    console.log(`[WIKI] ✗ Best ${best ? `"${best.cand.title}" (${best.total})` : "none"} < ${CONFIDENCE_THRESHOLD} → null`);
    setCache(cacheKey, null);
    return null;
  }

  console.log(`[WIKI] ✓ ACCEPT "${best.cand.title}" (confidence ${best.total})`);
  const data = await fetchExtract(best.cand.title);
  if (!data || data.extract.trim().length < 100) {
    console.log("[WIKI] No usable extract → null");
    setCache(cacheKey, null);
    return null;
  }

  // Attach the lead image (Wikimedia Commons original preferred).
  data.image = await fetchLeadImage(data.title);

  console.log(`[WIKI] Success — "${data.title}", ${data.extract.length} chars, image:${!!data.image}`);
  setCache(cacheKey, data);
  return data;
};

/* ── City attractions (unchanged) ────────────────────────────── */
const ATTRACTION_BLOCK_RE = /\b(history|list of|district|division|mandal|census|economy|demograph|climate|politics|administration|assembly|constituency|railway station|municipality)\b/i;
const looksLikePlace = (t) => t && !ATTRACTION_BLOCK_RE.test(t) && t.length <= 60;

const getWikipediaAttractions = async (city = "") => {
  if (!city.trim()) return [];
  const cacheKey = `attractions:${norm(city)}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached;

  const terms = [`${city} tourist attractions`, `${city} landmarks`, `${city} temple`, `${city} fort`];
  const seen = new Set();
  const names = [];
  for (const term of terms) {
    const hits = await searchCandidates(term);
    for (const h of hits) {
      const k = norm(h.title);
      if (seen.has(k) || !looksLikePlace(h.title)) continue;
      seen.add(k);
      names.push({ name: h.title, category: "attraction", description: "", source: "wikipedia" });
    }
  }
  const out = names.slice(0, 12);
  setCache(cacheKey, out);
  return out;
};

const clearWikiCache = () => { wikiCache.clear(); console.log("[WIKI] Cache cleared"); };
const getWikiCacheStats = () => ({ size: wikiCache.size, entries: [...wikiCache.keys()] });

module.exports = {
  getTempleWikiData,
  getSectionedExtract,
  getWikiImages,
  fetchLeadImage,
  getWikipediaAttractions,
  clearWikiCache,
  getWikiCacheStats,
};
