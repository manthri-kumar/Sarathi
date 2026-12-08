"use strict";

const { normalizeResearchResponse, evaluateResearchQuality, normalizeProviderError } = require("./contracts");

const createResearchOrchestrator = ({ primaryAgent, webAgent, synthesize = null } = {}) => ({
  async research(question, policy = {}) {
    const sources = [];
    const providerErrors = [];
    let primary = null;
    let web = null;

    if (primaryAgent?.research) {
      try { primary = await primaryAgent.research(question, policy); sources.push(...(primary.sources || [])); }
      catch (error) { providerErrors.push(normalizeProviderError(error)); }
    }

    const primaryQuality = evaluateResearchQuality({ sources, claims: primary?.claims || [], requiredFreshness: policy.requiredFreshness });
    if (!primaryQuality.useful && webAgent?.research) {
      try { web = await webAgent.research(question, policy); sources.push(...(web.sources || [])); }
      catch (error) { providerErrors.push(normalizeProviderError(error)); }
    }

    let answer = "";
    let claims = [...(primary?.claims || []), ...(web?.claims || [])];
    if (synthesize) {
      try {
        const synthesized = await synthesize({ question, sources, claims, policy });
        answer = synthesized?.answer || "";
        claims = synthesized?.claims || claims;
      } catch (error) { providerErrors.push(normalizeProviderError(error)); }
    }

    const quality = evaluateResearchQuality({ sources, claims, requiredFreshness: policy.requiredFreshness });
    return normalizeResearchResponse({
      status: quality.useful ? "complete" : (sources.length ? "partial" : "unavailable"),
      answer,
      sources,
      claims,
      missing: quality.useful ? [] : ["source-backed evidence sufficient for the requested answer"],
      providerErrors,
    });
  },
});

module.exports = { createResearchOrchestrator };
