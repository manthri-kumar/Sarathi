"use strict";

const { normalizeSource } = require("./contracts");
const { fetchPublicDocument } = require("./safeUrlFetcher");
const { asDocument } = require("./webResearchAgent");
const { extractClaims } = require("./verificationAgent");

const createPrimaryKnowledgeAgent = ({ wikipedia, fetcher = fetchPublicDocument } = {}) => ({
  async research(question, policy = {}) {
    const service = wikipedia || require("../wikipediaService");
    const entityName = typeof policy.entityName === "string" && policy.entityName.trim()
      ? policy.entityName.trim().slice(0, 200)
      : null;
    if (!entityName || typeof service.getTempleWikiData !== "function") return { sources: [], claims: [] };

    const documents = [];
    const jobs = [];
    if (policy.catalogUrl) jobs.push(fetcher(policy.catalogUrl, { timeoutMs: 6000, signal: policy.signal })
      .then(page => asDocument(page, policy)));
    if (policy.requiredFreshness !== "current") jobs.push(service.getTempleWikiData(entityName, {
      ...policy.location, research: true, signal: policy.signal, placeId: policy.placeId,
    }).then(data => {
    if (!data?.url || !data.extract) return null;
    const source = normalizeSource({
      title: data.title || entityName,
      url: data.url,
      publisher: "Wikipedia",
      category: "reference",
      excerpt: data.extract,
      freshness: "historical",
      credibilityScore: 0.6,
      coordinates: data.coordinates,
      retrievedAt: data.retrievedAt || new Date().toISOString(),
      documentVersion: data.documentVersion,
    });
    return source;
    }));
    const results = await Promise.allSettled(jobs);
    policy.signal?.throwIfAborted();
    for (const result of results) if (result.status === "fulfilled" && result.value) documents.push(result.value);
    if (!documents.length && results.some(r => r.status === "rejected")) throw new Error("Primary research unavailable");
    return { sources: documents, claims: extractClaims(documents) };
  },
});

module.exports = { createPrimaryKnowledgeAgent };
