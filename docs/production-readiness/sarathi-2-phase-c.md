# Sarathi 2.0 — Phase C implementation record

Date: 1 December 2026  
Status: **Provider foundation complete locally; no live provider calls**

## Changes

- Added replaceable Tavily and Brave web-search adapters with bounded result counts, timeouts, server-side key requirements, normalized results, and retryable/rate-limit error classification.
- Added `safeUrlFetcher.js` with HTTPS-only URLs, DNS resolution, private/link-local loopback blocking, redirect limits, content-type checks, response-size limits, and executable-markup stripping.
- Added `webResearchAgent.js` with bounded concurrency and a strict rule that search snippets are never promoted to evidence when the original page cannot be fetched.
- Added `primaryKnowledgeAgent.js` to expose the existing Wikipedia resolver through the shared evidence contract and mark it as historical/reference evidence.
- Added `researchOrchestrator.js` to run primary research first, fall back to web research when quality is insufficient, normalize partial/unavailable states, and preserve provider errors without exposing internals.
- Added authenticated additive research endpoints: `POST /api/research`, `POST /api/temples/research`, `POST /api/trip-planner/research`, and deterministic `POST /api/trip-planner/plan`. Existing endpoints remain unchanged.
- Added a compatibility-preserving chatbot research branch for research-shaped guide questions. When evidence is unavailable, it falls back to the existing guide service and retains the existing `{ reply }` response field.
- Added root `.env.example` with names only, including `TAVILY_API_KEY` and `BRAVE_SEARCH_API_KEY`.

## Verification

The focused Phase C tests pass: **9/9** across provider and controller tests. The complete server suite passes: **43/43**. Tests cover private-address blocking, executable-markup removal, fetched-source deduplication, snippet rejection, Wikipedia evidence mapping, web fallback, both-provider failure handling, endpoint validation, and deterministic plan output. No live web search, webpage retrieval, provider credential, or production data was used.

## Security boundary

The safe fetcher is a local defense-in-depth layer, not a complete production SSRF proof. Before release, staging must verify DNS rebinding behavior, proxy configuration, redirect chains, provider quota responses, and outbound egress policy. Provider keys remain server-side and are never returned in the response contract.

## Next phase

Temple and chatbot integration now exists behind additive fields and authenticated routes. Phase D should complete Temple Explorer UI consumption, add route-level auth/response tests, and integrate research-backed evidence into the existing budget planner UI without changing legacy defaults.
