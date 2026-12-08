"use strict";

const { normalizeSource } = require("./contracts");

const createPrimaryKnowledgeAgent = ({ wikipedia } = {}) => ({
  async research(question, policy = {}) {
    const service = wikipedia || require("../wikipediaService");
    const entityName = typeof policy.entityName === "string" && policy.entityName.trim()
      ? policy.entityName.trim().slice(0, 200)
      : null;
    if (!entityName || typeof service.getTempleWikiData !== "function") return { sources: [], claims: [] };

    const data = await service.getTempleWikiData(entityName, policy.location || {});
    if (!data?.url || !data.extract) return { sources: [], claims: [] };
    const source = normalizeSource({
      title: data.title || entityName,
      url: data.url,
      publisher: "Wikipedia",
      category: "reference",
      excerpt: data.extract,
      freshness: "historical",
      credibilityScore: 0.6,
    });
    if (!source) return { sources: [], claims: [] };
    return {
      sources: [source],
      claims: [{
        text: data.extract.slice(0, 1_000),
        claimType: policy.claimType || "historical",
        supportingSourceIds: [source.sourceId],
        confidence: "medium",
        uncertainty: "Wikipedia is a reference source; current operational details require a current authoritative source.",
      }],
      question,
    };
  },
});

module.exports = { createPrimaryKnowledgeAgent };
