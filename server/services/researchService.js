"use strict";

const { createPrimaryKnowledgeAgent } = require("./research/primaryKnowledgeAgent");
const { createWebResearchAgent } = require("./research/webResearchAgent");
const { createResearchOrchestrator } = require("./research/researchOrchestrator");
const TavilySearchProvider = require("./research/providers/TavilySearchProvider");
const BraveSearchProvider = require("./research/providers/BraveSearchProvider");

const getWebAgent = () => {
  if (process.env.TAVILY_API_KEY) return createWebResearchAgent({ provider: new TavilySearchProvider() });
  if (process.env.BRAVE_SEARCH_API_KEY) return createWebResearchAgent({ provider: new BraveSearchProvider() });
  return null;
};

// Drafts are bounded extracts. Unchecked generated prose must never bypass
// the independent verifier, including when retrieval only partly succeeds.
const research = async (question, policy = {}) => createResearchOrchestrator({
  primaryAgent: createPrimaryKnowledgeAgent(),
  webAgent: getWebAgent(),
}).research(question, policy);

module.exports = { research, getWebAgent };
