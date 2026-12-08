const test = require("node:test");
const assert = require("node:assert/strict");
const {
  canonicalizeUrl,
  normalizeSource,
  normalizeResearchResponse,
  evaluateResearchQuality,
} = require("../services/research/contracts");

test("normalizes only HTTPS sources and removes fragments", () => {
  assert.equal(canonicalizeUrl("http://example.com/page"), null);
  assert.equal(canonicalizeUrl("https://example.com/page#section"), "https://example.com/page");
  assert.equal(normalizeSource({ url: "https://example.com/page#x", title: "Example" }).domain, "example.com");
});

test("normalizes research responses and drops unsupported claim references", () => {
  const response = normalizeResearchResponse({
    status: "complete",
    answer: "A sourced answer.",
    sources: [{ url: "https://example.com/facts", title: "Facts", excerpt: "Evidence" }],
    claims: [
      { text: "Supported", claimType: "historical", supportingSourceIds: ["missing"] },
      { text: "Linked", supportingSourceIds: [] },
    ],
  });
  assert.equal(response.schemaVersion, 1);
  assert.equal(response.sources.length, 1);
  assert.deepEqual(response.claims[0].supportingSourceIds, []);
  assert.equal(response.claims[1].confidence, "unknown");
});

test("deduplicates sources and requires source-backed claims", () => {
  const source = normalizeSource({ url: "https://example.com/facts", title: "Facts", excerpt: "Long evidence" });
  const claims = [{ text: "Fact", supportingSourceIds: [source.sourceId] }];
  assert.equal(evaluateResearchQuality({ sources: [source, source], claims }).useful, true);
  assert.equal(evaluateResearchQuality({ sources: [source], claims: [{ text: "Unsupported", supportingSourceIds: [] }] }).useful, false);
});
