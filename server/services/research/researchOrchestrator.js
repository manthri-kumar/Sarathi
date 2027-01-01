"use strict";

const { randomUUID } = require("node:crypto");
const { requestSignal } = require("../ChatRequestContext");
const { dedupeSources, normalizeProviderError } = require("./contracts");
const { extractClaims, verifyDraft } = require("./verificationAgent");
const { catalogPolicy } = require("./templeCatalog");

// One primary evidence pass and at most one secondary search. The verifier
// recomputes support from the underlying documents even for a confident draft.
const createResearchOrchestrator = ({ primaryAgent, webAgent, synthesize = null } = {}) => ({
  async research(question, policy = {}) {
    const started = Date.now();
    const traceId = randomUUID();
    const parent = policy.signal || requestSignal();
    const deadline = AbortSignal.timeout(14500);
    const signal = parent ? AbortSignal.any([parent, deadline]) : deadline;
    const rules = { ...catalogPolicy(policy), signal };
    const providerErrors = [];
    const tools = [];
    let sources = [];
    let claims = [];

    const tool = async (name, run) => {
      const start = Date.now();
      let onAbort;
      try {
        signal.throwIfAborted();
        const stop = new Promise((_, reject) => {
          onAbort = () => reject(signal.reason);
          signal.addEventListener("abort", onAbort, { once: true });
        });
        return await Promise.race([run(), stop]);
      } catch (error) {
        parent?.throwIfAborted();
        const code = error?.code === "PROVIDER_RATE_LIMITED" ? error.code :
          deadline.aborted ? "RESEARCH_TIMEOUT" : "PROVIDER_UNAVAILABLE";
        providerErrors.push(normalizeProviderError({ code, retryable: !!error?.retryable }));
        return null;
      } finally {
        if (onAbort) signal.removeEventListener("abort", onAbort);
        tools.push({ name, durationMs: Date.now() - start });
      }
    };
    const ingest = (result) => {
      if (!Array.isArray(result?.sources)) return;
      const docs = dedupeSources(result.sources.slice(0, 6));
      sources = dedupeSources([...sources, ...docs]).slice(0, 8);
      claims.push(...(Array.isArray(result.claims) && result.claims.length ?
        result.claims.slice(0, 40) : extractClaims(docs)));
    };

    if (primaryAgent?.research) ingest(await tool("primary", () => primaryAgent.research(question, rules)));
    const review = () => verifyDraft({ question, policy: rules, sources, claims });
    const initial = review();
    if (webAgent?.research && !deadline.aborted && (initial.verification.needsResearch ||
        (rules.claimType === "historical" && initial.sources.length < 2))) {
      ingest(await tool("secondary", () => webAgent.research(question, rules)));
    }
    if (synthesize && !deadline.aborted && sources.length) {
      const candidate = await tool("draft", () => synthesize({ question, sources, claims, policy: rules }));
      // The only permitted draft output is a list of checkable propositions.
      if (Array.isArray(candidate?.claims) && candidate.claims.length) claims = candidate.claims.slice(0, 40);
    }
    parent?.throwIfAborted();
    const result = review();
    result.providerErrors = providerErrors;
    result.verification = { ...result.verification, traceId, tools, durationMs: Date.now() - started };
    // Return the exact cited material, excluding unrelated page content.
    if (result.claims.length) result.sources = result.sources.map(doc => ({ ...doc,
      excerpt: result.claims.filter(c => c.supportingSourceIds.includes(doc.sourceId)).map(c => c.text).join("\n") }));
    return result;
  },
});

module.exports = { createResearchOrchestrator };
