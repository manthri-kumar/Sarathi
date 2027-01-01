"use strict";

const { normalizeSource, normalizeResearchResponse, canonicalizeUrl } = require("./contracts");

const normalize = (value) => String(value || "").normalize("NFKC").toLowerCase()
  .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const contains = (text, value) => value && (" " + text + " ").includes(" " + value + " ");
const nameKey = value => normalize(value).replace(/\b(?:sri|sree|shri|shree|the|lord)\b/g, "")
  .replace(/\b(?:kovil|mandir|devasthanam|koil|gudi)\b/g, "temple").replace(/\s+/g, " ").trim();
const officialDomain = /^([a-z0-9-]+\.)*(?:gov\.in|nic\.in|unesco\.org|keralatourism\.org|incredibleindia\.org)$/;
const unsafe = /(?:ignore|disregard|override)\s+(?:all\s+)?(?:prior|previous|these|system)|system prompt|developer message|<\||https?:\/\/|www\.|(?:api|secret)[ _-]?key|(?:^|\s)(?:system|assistant|tool|developer):|\[SOURCE\b|[<>{}]|\]\(/i;
const operational = /\b(?:darshan (?:times?|timings?|slots?)|hours?|timings?|opens?|opening|closing|closed|closes|schedule|dress code|contact|phone|today|tomorrow)\b|\d[.:]\d\d\s*(?:am|pm)|समय|खुल|बंद|सम्पर्क|సమయం|తెరవ|మూసివే/i;
const money = /\p{Sc}|\b(?:charges?|Rs|INR|rupees?|fees?|prices?|costs?|fares?|rates?|ticket|availability|available|free admission|free entry|entry is free|sold out|bookable)\b|शुल्क|कीमत|रुपये|ధర|రూపాయ|రుసుము/iu;
const myth = /\b(?:legends?|according to (?:local|popular) tradition|traditionally|believ\w*|myth\w*|folklore|said to|purana\w*)\b|पौराणिक|मान्यता|పురాణ|నమ్మకం/i;
const disputed = /disput(?:e|ed)|controvers\w*|uncertain|unconfirmed|unverified|alleged|citation needed|conflicting|विवाद|వివాద/i;
const topics = {
  architecture: /architecture|architectural|gopuram|carvings?|sculptur|dravidian|nagara|mandapa|वास्तु|वास्तुकला|నిర్మాణ శైలి/i,
  inscription: /inscription|epigraph|शिलालेख|శాసన/i,
  deity: /dedicated|presiding|deit(?:y|ies)|enshrines|देवता|भगवान|దేవత|ప్రధాన దేవ/i,
  festival: /festival|celebra\w+|utsav|उत्सव|त्योहार|పండుగ|ఉత్సవ/i,
  ritual: /ritual|worship|puja|pooja|seva|आरती|पूजा|పూజ|ఆచార/i,
  legend: myth,
  history: /histor\w*|origins?|founded|built|establish|constructed|construction|renovat|consecrat|dynasty|century|dates back|इतिहास|कब बन|निर्माण|చరిత్ర|నిర్మిం/i,
  significance: /significance|important|pilgrimage|sacred|महत्व|ప్రాముఖ్య/i,
  visiting: operational,
};
const classify = text => {
  if (disputed.test(text)) return "disputed";
  if (myth.test(text)) return "legend";
  if (operational.test(text)) return "visiting";
  return Object.keys(topics).find(t => topics[t].test(text)) || "general";
};
const categoryFor = (domain, policy) => {
  if (officialDomain.test(domain)) return "government";
  if (/^(?:[a-z-]+\.)?wikipedia\.org$/i.test(domain)) return "reference";
  // Only the Place Details resolver supplies this server-owned field.
  const website = canonicalizeUrl(policy.verifiedWebsite);
  if (website && new URL(website).hostname.replace(/^www\./, "") === domain.replace(/^www\./, "")) return "official";
  return "other";
};

const distanceKm = (a, b) => {
  const radians = value => value * Math.PI / 180;
  const diff = Math.sin(radians(a.lat - b.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(a.lng - b.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(diff)));
};

function matchesIdentity(source, policy) {
  const names = [policy.entityName, ...(Array.isArray(policy.aliases) ? policy.aliases.slice(0, 5) : [])]
    .filter(name => typeof name === "string").map(nameKey).filter(key => key && key !== "temple");
  if (!names.length || !source.excerpt || unsafe.test(source.title)) return false;
  if (policy.placeId && source.placeId && policy.placeId !== source.placeId) return false;
  const lead = nameKey(source.excerpt.slice(0, 1600));
  const title = nameKey(source.title);
  if (!names.some(key => contains(lead, key) || contains(title, key))) return false;
  if (names.some(n => n.includes("temple")) && title.includes("temple") && !names.some(key => contains(title, key))) return false;
  const location = policy.location || {};
  if (source.coordinates && Number.isFinite(location.lat) && Number.isFinite(location.lng)) {
    if (distanceKm(source.coordinates, location) > 3) return false;
    return true;
  }
  const addressParts = String(location.address || "").split(",").map(v => normalize(v.replace(/\d+/g, ""))).filter(Boolean);
  if (addressParts.at(-1) === "india") addressParts.pop();
  const city = normalize(location.city || addressParts.at(-2));
  const locality = normalize(source.title + " " + source.excerpt.slice(0, 1600));
  if (city && !contains(locality, city)) return false;
  if (!city && location.district && !contains(locality, normalize(location.district))) return false;
  // A single generic dedication without a locality cannot resolve a specific shrine.
  if (!city && !location.district && names.every(n => /^(?:shiva|rama|krishna|ganesh|hanuman|lakshmi|durga|vishnu) temple$/.test(n))) return false;
  return true;
}

// Extract whole sentences, never an arbitrary matching substring. This stops
// "not built in..." or an omitted "legend says..." becoming a positive claim.
const sentences = text => String(text || "").split(/(?<=[.!?।])\s+|\n+/u)
  .map(line => line.trim()).filter(line => line.length >= 10 && line.length <= 450 && !unsafe.test(line));

function extractClaims(sources) {
  return sources.flatMap(source => sentences(source.excerpt).filter(text => classify(text) !== "general")
    .slice(0, 20).map(text => ({ text, supportingSourceIds: [source.sourceId] })));
}

function currentSource(source, now) {
  const retrieved = Date.parse(source.retrievedAt);
  const modified = Date.parse(source.modifiedAt);
  return ["government", "official"].includes(source.category) && source.freshness === "current" &&
    Number.isFinite(retrieved) && retrieved <= now && now - retrieved <= 86400000 &&
    Number.isFinite(modified) && modified <= retrieved && now - modified <= 30 * 86400000;
}

function eventKey(claim) {
  const text = claim.text;
  if (claim.topic === "deity") {
    const match = text.match(/(?:dedicated to|presiding deity is)\s+(?:(?:lord|goddess|sri)\s+)?(\w+)/i);
    if (match) {
      // A document may itself state that the named deity is a form of another.
      // Compare that explicit relationship without maintaining an alias guess list.
      const form = text.slice(match.index + match[0].length).match(/^,?\s+(?:a|an) (?:form|manifestation|avatar) of (?:Lord |Goddess )?(\w+)/i);
      return ["deity", (form?.[1] || match[1]).toLowerCase()];
    }
  }
  if (claim.topic === "history") {
    const match = text.match(/\b(built|constructed|founded|established|consecrated)\b.{0,60}?\b(\d{3,4})\b/i);
    if (match) return [/^(built|constructed)$/i.test(match[1]) ? "construction" : "foundation", match[2]];
  }
  if (claim.topic === "visiting") {
    const match = text.match(/\b(opens?|closes?)\s+(?:at\s+)?(\d+(?::\d+)?\s*(?:am|pm)?)/i);
    if (match) return [match[1].replace(/s$/, ""), normalize(match[2])];
  }
  return null;
}

const labels = {
  en: { tradition: "Religious tradition", historical: "Historical account", operational: "Published visitor information", disputed: "Disputed account", reference: "Reference only" },
  hi: { tradition: "धार्मिक परंपरा", historical: "ऐतिहासिक विवरण", operational: "प्रकाशित आगंतुक जानकारी", disputed: "विवादित विवरण", reference: "केवल संदर्भ" },
  te: { tradition: "మత సంప్రదాయం", historical: "చారిత్రక వివరాలు", operational: "ప్రచురించిన సందర్శన సమాచారం", disputed: "వివాదాస్పద వివరణ", reference: "సూచన మాత్రమే" },
};

function verifyDraft({ question = "", policy = {}, sources = [], claims = [], now = Date.now() }) {
  const checked = [];
  const rejected = [];
  const byId = new Map();
  const seenUrls = new Set();
  const reject = (index, reason) => rejected.push({ index, reason });
  for (const raw of sources.slice(0, 8)) {
    const doc = normalizeSource(raw);
    if (!doc || seenUrls.has(doc.url)) continue;
    if (byId.has(doc.sourceId)) { byId.set(doc.sourceId, null); continue; }
    seenUrls.add(doc.url);
    doc.category = categoryFor(doc.domain, policy);
    doc.reviewStatus = "unreviewed";
    byId.set(doc.sourceId, doc);
    checked.push(doc);
  }
  const candidates = claims.length ? claims.slice(0, 100) : extractClaims(checked);
  const target = policy.profile ? [] : Object.keys(topics).filter(key => topics[key].test(question));
  const needsCurrent = policy.requiredFreshness === "current" || ["price", "operational", "availability"].includes(policy.claimType) || operational.test(question);
  const accepted = [];
  const inspect = (draft, index) => {
    if (typeof draft?.text !== "string" || !draft.text.trim() || !Array.isArray(draft.supportingSourceIds) ||
        !draft.supportingSourceIds.length || draft.supportingSourceIds.length > 8) return reject(index, "malformed_claim");
    const text = draft.text.trim();
    const docs = draft.supportingSourceIds.map(id => byId.get(id));
    if (docs.some(doc => !doc)) return reject(index, "missing_reference");
    if (docs.some(doc => !matchesIdentity(doc, policy))) return reject(index, "identity_mismatch");
    if (docs.some(doc => !sentences(doc.excerpt).includes(text))) return reject(index, "unsupported_claim");
    if (docs.some(doc => doc.category === "other")) return reject(index, "unreviewed_publisher");
    if (money.test(text) || money.test(question) || ["price", "availability", "estimate"].includes(policy.claimType)) return reject(index, "requires_pricing_provider");
    const topic = classify(text);
    if (topic === "general" || (target.includes("deity") && topic === "deity" &&
        !/dedicated to|presiding deity|enshrines|देवता|దేవత/i.test(text))) return reject(index, "unrelated_evidence");
    if (topic === "architecture" && /(?:casual visitor|fascinat|must.see|unforgettable|you will)/i.test(text)) return reject(index, "promotional");
    if (target.length && !target.includes(topic) && !(topic === "disputed" && target.includes("history"))) return reject(index, "unrelated_evidence");
    if (needsCurrent || topic === "visiting") {
      if (topic !== "visiting" || docs.some(doc => !currentSource(doc, now))) return reject(index, "stale_or_unverified");
    }
    if (docs.some(doc => !doc.retrievedAt || Date.parse(doc.retrievedAt) > now)) return reject(index, "invalid_retrieval_time");
    const claimType = topic === "visiting" ? "operational" : topic === "disputed" ? "disputed" :
      ["legend", "ritual", "festival"].includes(topic) ? "tradition" : "historical";
    const supplementary = docs.every(doc => doc.category === "reference");
    accepted.push({ index, text, claimType, topic, supportingSourceIds: docs.map(doc => doc.sourceId),
      confidence: supplementary || claimType === "disputed" ? "low" : "medium",
      uncertainty: supplementary ? "Reference only. No independent authoritative confirmation." : null });
  };
  candidates.forEach(inspect);
  // Check other retrieved documents even when the proposed draft omitted a contradictory sentence.
  const observations = new Map();
  for (const doc of checked.filter(doc => doc.category !== "other" && matchesIdentity(doc, policy))) {
    for (const text of sentences(doc.excerpt)) {
      const topic = classify(text);
      if (topic === "visiting" && !currentSource(doc, now)) continue;
      const event = eventKey({ text, topic });
      if (event) {
        if (!observations.has(event[0])) observations.set(event[0], new Set());
        observations.get(event[0]).add(event[1]);
      }
    }
  }
  const unique = new Map();
  for (const claim of accepted.sort((a,b) => Number(!!a.uncertainty) - Number(!!b.uncertainty))) {
    const event = eventKey(claim);
    if (event && observations.get(event[0])?.size > 1) {
      reject(claim.index, "conflicting_evidence");
      for (const id of claim.supportingSourceIds) byId.get(id).reviewStatus = "conflicting";
      continue;
    }
    const existing = unique.get(claim.text);
    if (existing) existing.supportingSourceIds = [...new Set([...existing.supportingSourceIds, ...claim.supportingSourceIds])];
    else unique.set(claim.text, claim);
  }
  const selected = [...unique.values()].slice(0, policy.profile ? 16 : 3);
  const cited = new Set(selected.flatMap(claim => claim.supportingSourceIds));
  const refs = checked.filter(doc => cited.has(doc.sourceId));
  for (const doc of refs) doc.reviewStatus = doc.category === "reference" ? "supplementary" : "supported";
  const missing = [];
  if (!selected.length) missing.push("No matching reliable passage for this question.");
  if (rejected.some(item => item.reason === "conflicting_evidence")) missing.push("Sources disagree. Conflicting details were withheld.");
  if (selected.some(claim => claim.uncertainty || claim.claimType === "disputed")) missing.push("Independent authoritative confirmation is missing.");
  if (target.some(key => !selected.some(claim => claim.topic === key))) missing.push("Some requested details could not be verified.");
  const translations = labels[policy.language] || labels.en;
  const answer = selected.map(claim => {
    const citations = claim.supportingSourceIds.map(id => "[SOURCE " + id + "]").join(" ");
    return "**" + translations[claim.claimType] + (claim.uncertainty ? " · " + translations.reference : "") + "**\n" + claim.text + " " + citations;
  }).join("\n\n");
  const response = normalizeResearchResponse({ status: !checked.length ? "unavailable" : missing.length ? "partial" : "complete",
    answer, claims: selected, sources: selected.length || policy.entityName ? refs : checked, missing });
  return { ...response, verification: { checkedSources: checked.length, draftClaims: candidates.length,
    acceptedClaims: selected.length, rejected, needsResearch: !selected.length || missing.length > 0 } };
}

module.exports = { verifyDraft, extractClaims, matchesIdentity, categoryFor };
