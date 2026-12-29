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
    const entity = typeof policy.entityName === "string" ? policy.entityName.trim().slice(0, 160) : "";
    const locality = String(policy.location?.city || policy.location?.address || "").trim().slice(0, 120);
    const focused = [entity, locality, query].filter(Boolean).join(" ").slice(0, 500);
    const searches = [focused];
    if (entity) searches.push([entity, locality, "official tourism temple history"].filter(Boolean).join(" ").slice(0, 500));
    const discovered = [];
    for (const searchQuery of [...new Set(searches)]) {
      const hits = await provider.search(searchQuery, { ...policy, maxResults: Math.min(maxResults, 3) });
      discovered.push(...hits);
      if (discovered.length >= maxResults) break;
    }
    const seen = new Set();
    const results = discovered.filter((item) => {
      if (!item?.url || seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });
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
