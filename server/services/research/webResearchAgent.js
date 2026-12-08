"use strict";

const { normalizeSource, dedupeSources } = require("./contracts");
const { fetchPublicDocument } = require("./safeUrlFetcher");

const runWithConcurrency = async (items, worker, limit = 3) => {
  const output = [];
  let cursor = 0;
  const consume = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      output[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, consume));
  return output;
};

const createWebResearchAgent = ({ provider, fetcher = fetchPublicDocument, maxResults = 5 } = {}) => ({
  async research(query, policy = {}) {
    const results = await provider.search(query, { maxResults, ...policy });
    const documents = await runWithConcurrency(results.slice(0, maxResults), async (result) => {
      if (!result?.url) return null;
      try {
        const fetched = await fetcher(result.url, { timeoutMs: policy.timeoutMs || 8_000 });
        if (!fetched?.text?.trim()) return null;
        return normalizeSource({
          title: result.title,
          url: fetched.url,
          publisher: new URL(fetched.url).hostname,
          category: policy.category || "other",
          excerpt: fetched.text,
          freshness: policy.freshness || "unknown",
          credibilityScore: result.score,
        });
      } catch {
        // Search snippets are discovery hints only. They are never promoted to
        // evidence when the original page cannot be fetched safely.
        return null;
      }
    }, Math.max(1, Math.min(3, Number(policy.concurrency) || 3)));
    return { provider: provider.name || "web", sources: dedupeSources(documents.filter(Boolean)) };
  },
});

module.exports = { createWebResearchAgent, runWithConcurrency };
