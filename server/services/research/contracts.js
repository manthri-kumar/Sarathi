"use strict";

const crypto = require("crypto");

const RESEARCH_SCHEMA_VERSION = 1;
const MAX_TITLE_LENGTH = 300;
const MAX_EXCERPT_LENGTH = 8_000;

const SOURCE_CATEGORIES = new Set([
  "government",
  "official",
  "institution",
  "publication",
  "reference",
  "provider",
  "other",
]);

const CLAIM_TYPES = new Set([
  "historical",
  "tradition",
  "disputed",
  "operational",
  "estimate",
  "route",
  "price",
  "availability",
  "identity",
  "general",
]);

const FRESHNESS_VALUES = new Set(["current", "recent", "historical", "unknown"]);

const asTrimmedString = (value, max = 1_000) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const canonicalizeUrl = (value) => {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !url.hostname.includes(".") || /^\d[\d.]+$/.test(url.hostname) ||
        /\.(?:localhost|local|internal)$/.test(url.hostname) ||
        [...url.searchParams.keys()].some(key => /^(?:token|key|api_key|access_token|signature)$/i.test(key))) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
};

const sourceIdFor = (url, title = "") =>
  crypto.createHash("sha256").update(`${url}\n${title}`).digest("hex").slice(0, 24);

const timestamp = value => typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const normalizeSource = (input = {}) => {
  if (!input || typeof input !== "object") return null;
  const url = canonicalizeUrl(input.url);
  if (!url) return null;

  const title = asTrimmedString(input.title, MAX_TITLE_LENGTH) || url;
  const category = SOURCE_CATEGORIES.has(input.category) ? input.category : "other";
  const freshness = FRESHNESS_VALUES.has(input.freshness) ? input.freshness : "unknown";
  const retrievedAt = timestamp(input.retrievedAt);
  const excerpt = asTrimmedString(input.excerpt, MAX_EXCERPT_LENGTH);

  return {
    sourceId: typeof input.sourceId === "string" && /^[\w:-]{1,80}$/.test(input.sourceId) ? input.sourceId : sourceIdFor(url, title),
    title,
    url,
    publisher: asTrimmedString(input.publisher, 200) || new URL(url).hostname,
    domain: new URL(url).hostname,
    category,
    retrievedAt,
    excerpt,
    modifiedAt: timestamp(input.modifiedAt),
    documentVersion: asTrimmedString(input.documentVersion, 100) || sourceIdFor(url, excerpt),
    reviewStatus: ["supported", "supplementary", "conflicting"].includes(input.reviewStatus) ? input.reviewStatus : "unreviewed",
    placeId: asTrimmedString(input.placeId, 200) || null,
    coordinates: Number.isFinite(input.coordinates?.lat) && Number.isFinite(input.coordinates?.lng)
      ? { lat: input.coordinates.lat, lng: input.coordinates.lng } : null,
    claims: Array.isArray(input.claims) ? input.claims.slice(0, 50).map((claim) => asTrimmedString(claim, 500)).filter(Boolean) : [],
    credibilityScore: Number.isFinite(Number(input.credibilityScore))
      ? Math.max(0, Math.min(1, Number(input.credibilityScore)))
      : null,
    freshness,
  };
};

const normalizeClaim = (input = {}, sourceIds = new Set()) => {
  if (!input || typeof input !== "object") return null;
  const text = asTrimmedString(input.text, 1_000);
  if (!text) return null;
  const claimType = CLAIM_TYPES.has(input.claimType) ? input.claimType : "general";
  const supportingSourceIds = Array.isArray(input.supportingSourceIds)
    ? [...new Set(input.supportingSourceIds.filter((id) => sourceIds.has(id)).map((id) => asTrimmedString(id, 80)))]
    : [];

  return {
    text,
    claimType,
    topic: asTrimmedString(input.topic, 50) || "general",
    supportingSourceIds,
    confidence: ["high", "medium", "low", "unknown"].includes(input.confidence) ? input.confidence : "unknown",
    uncertainty: asTrimmedString(input.uncertainty, 500) || null,
  };
};

const normalizeResearchResponse = (input = {}) => {
  const sources = (Array.isArray(input.sources) ? input.sources : [])
    .map(normalizeSource)
    .filter(Boolean);
  const sourceIds = new Set(sources.map((source) => source.sourceId));
  const claims = (Array.isArray(input.claims) ? input.claims : [])
    .map((claim) => normalizeClaim(claim, sourceIds))
    .filter(Boolean);
  const status = ["complete", "partial", "unavailable"].includes(input.status) ? input.status : "unavailable";

  return {
    schemaVersion: RESEARCH_SCHEMA_VERSION,
    status,
    answer: asTrimmedString(input.answer, 12_000),
    sources,
    claims,
    missing: Array.isArray(input.missing) ? input.missing.map((item) => asTrimmedString(item, 300)).filter(Boolean).slice(0, 30) : [],
    providerErrors: Array.isArray(input.providerErrors)
      ? input.providerErrors.map((error) => normalizeProviderError(error)).slice(0, 10)
      : [],
    generatedAt: new Date().toISOString(),
  };
};

const normalizeProviderError = (input = {}) => ({
  code: asTrimmedString(input.code, 80) || "PROVIDER_UNAVAILABLE",
  message: asTrimmedString(input.message, 300) || "Research provider unavailable.",
  retryable: Boolean(input.retryable),
  partial: Boolean(input.partial),
});

const dedupeSources = (sources = []) => {
  const byUrl = new Map();
  for (const source of sources) {
    const normalized = normalizeSource(source);
    if (!normalized) continue;
    const previous = byUrl.get(normalized.url);
    if (!previous || (normalized.excerpt.length > previous.excerpt.length)) byUrl.set(normalized.url, normalized);
  }
  return [...byUrl.values()];
};

const evaluateResearchQuality = ({ sources = [], claims = [], requiredFreshness = null } = {}) => {
  const normalizedSources = dedupeSources(sources);
  const sourceIds = new Set(normalizedSources.map((source) => source.sourceId));
  const supportedClaims = claims.filter((claim) =>
    Array.isArray(claim.supportingSourceIds) && claim.supportingSourceIds.some((id) => sourceIds.has(id))
  );
  const freshEnough = requiredFreshness
    ? normalizedSources.some((source) => source.freshness === requiredFreshness || source.freshness === "current")
    : normalizedSources.length > 0;
  const useful = normalizedSources.length > 0 && supportedClaims.length > 0 && freshEnough;

  return {
    useful,
    sourceCount: normalizedSources.length,
    supportedClaimCount: supportedClaims.length,
    hasFreshEnoughSource: freshEnough,
    reason: useful ? null : "Insufficient source-backed evidence for the requested answer.",
  };
};

module.exports = {
  RESEARCH_SCHEMA_VERSION,
  SOURCE_CATEGORIES,
  CLAIM_TYPES,
  canonicalizeUrl,
  normalizeSource,
  normalizeClaim,
  normalizeResearchResponse,
  normalizeProviderError,
  dedupeSources,
  evaluateResearchQuality,
};
