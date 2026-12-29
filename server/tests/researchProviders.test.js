const test = require("node:test");
const assert = require("node:assert/strict");
const { stripUnsafeMarkup, isPrivateIp } = require("../services/research/safeUrlFetcher");
const { createWebResearchAgent } = require("../services/research/webResearchAgent");
const { createResearchOrchestrator } = require("../services/research/researchOrchestrator");
const { createPrimaryKnowledgeAgent } = require("../services/research/primaryKnowledgeAgent");

test("blocks private address ranges and strips executable markup", () => {
  assert.equal(isPrivateIp("127.0.0.1"), true);
  assert.equal(isPrivateIp("10.0.0.4"), true);
  assert.equal(isPrivateIp("8.8.8.8"), false);
  assert.equal(stripUnsafeMarkup("<script>alert(1)</script><p>Trusted text</p>"), "Trusted text");
});

test("web agent fetches bounded sources and deduplicates URLs", async () => {
  const agent = createWebResearchAgent({
    provider: { name: "mock", async search() { return [
      { title: "One", url: "https://example.com/a#x", excerpt: "A" },
      { title: "Duplicate", url: "https://example.com/a", excerpt: "Longer evidence" },
    ]; } },
    fetcher: async (url) => ({ url: url.split("#")[0], text: "Fetched evidence" }),
  });
  const result = await agent.research("temple history");
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].url, "https://example.com/a");
});

test("web agent does not promote an unfetched search snippet to evidence", async () => {
  const agent = createWebResearchAgent({
    provider: { name: "mock", async search() { return [{ title: "Snippet", url: "https://example.com/a", excerpt: "Unverified snippet" }]; } },
    fetcher: async () => { throw new Error("blocked"); },
  });
  const result = await agent.research("temple timing");
  assert.equal(result.sources.length, 0);
});

test("temple web fallback searches selected identity and locality within a bounded request budget", async () => {
  const queries = [];
  const agent = createWebResearchAgent({
    provider: { name: "mock", async search(query) { queries.push(query); return []; } },
    fetcher: async () => { throw new Error("unused"); },
  });
  await agent.research("What is special about this temple?", { entityName: "Trishakti Temple", location: { city: "Visakhapatnam" } });
  assert.equal(queries.length, 2);
  assert.ok(queries.every((query) => query.includes("Trishakti Temple") && query.includes("Visakhapatnam")));
});

test("primary knowledge agent preserves Wikipedia evidence and marks it historical", async () => {
  const agent = createPrimaryKnowledgeAgent({
    wikipedia: { async getTempleWikiData() { return { title: "Example Temple", url: "https://en.wikipedia.org/wiki/Example_Temple", extract: "A historical reference extract." }; } },
  });
  const result = await agent.research("history", { entityName: "Example Temple" });
  assert.equal(result.sources[0].freshness, "historical");
  assert.equal(result.claims[0].supportingSourceIds[0], result.sources[0].sourceId);
});

test("orchestrator falls back to web research when primary evidence is insufficient", async () => {
  const orchestrator = createResearchOrchestrator({
    primaryAgent: { async research() { return { sources: [], claims: [] }; } },
    webAgent: { async research() { return { sources: [{ url: "https://example.com/facts", title: "Facts", excerpt: "Evidence" }], claims: [] }; } },
  });
  const response = await orchestrator.research("current temple timings");
  assert.equal(response.status, "partial");
  assert.equal(response.sources.length, 1);
  assert.equal(response.providerErrors.length, 0);
});

test("orchestrator reports unavailable when both agents fail", async () => {
  const orchestrator = createResearchOrchestrator({
    primaryAgent: { async research() { throw new Error("primary down"); } },
    webAgent: { async research() { throw new Error("web down"); } },
  });
  const response = await orchestrator.research("history");
  assert.equal(response.status, "unavailable");
  assert.equal(response.providerErrors.length, 2);
  assert.equal(response.providerErrors[0].code, "PROVIDER_UNAVAILABLE");
});
