"use strict";

const { normalizeSource, dedupeSources, canonicalizeUrl } = require("./contracts");
const { fetchPublicDocument } = require("./safeUrlFetcher");
const { categoryFor } = require("./verificationAgent");

const asDocument = (fetched, policy) => {
  const url = canonicalizeUrl(fetched?.url);
  if (!url || !fetched.text?.trim()) return null;
  const host = new URL(url).hostname;
  const category = categoryFor(host, policy);
  const age = Date.now() - Date.parse(fetched.modifiedAt);
  return normalizeSource({
    title: fetched.title || host, url, category, excerpt: fetched.text,
    retrievedAt: fetched.retrievedAt || new Date().toISOString(), modifiedAt: fetched.modifiedAt,
    freshness: age >= 0 && age <= 30 * 86400000 ? "current" : "unknown",
  });
};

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
    const locality = String(policy.location?.city || policy.location?.district || "").trim().slice(0, 120);
    const focused = [entity, locality, query].filter(Boolean).join(" ").slice(0, 500);
    const searches = [focused];
    if (entity) searches.push([entity, locality, "official tourism temple history"].filter(Boolean).join(" ").slice(0, 500));
    const discovered = [];
    for (const searchQuery of [...new Set(searches)]) {
      policy.signal?.throwIfAborted();
      const hits = await provider.search(searchQuery, { ...policy, maxResults: Math.min(maxResults, 3) });
      discovered.push(...hits);
      if (discovered.length >= maxResults) break;
    }
    const seen = new Set();
    const results = discovered.filter((item) => {
      const url = canonicalizeUrl(item?.url);
      if (!url || seen.has(url)) return false;
      if (entity && categoryFor(new URL(url).hostname, policy) === "other") return false;
      seen.add(url);
      return true;
    });
    const documents = await runWithConcurrency(results.slice(0, maxResults), async (result) => {
      if (!result?.url) return null;
      try {
        const fetched = await fetcher(result.url, { timeoutMs: policy.timeoutMs || 8_000, signal: policy.signal });
        return asDocument(fetched, policy);
      } catch {
        policy.signal?.throwIfAborted();
        // Search snippets are discovery hints only. They are never promoted to
        // evidence when the original page cannot be fetched safely.
        return null;
      }
    }, Math.max(1, Math.min(3, Number(policy.concurrency) || 3)));
    return { provider: provider.name || "web", sources: dedupeSources(documents.filter(Boolean)) };
  },
});

module.exports = { createWebResearchAgent, runWithConcurrency, asDocument };
