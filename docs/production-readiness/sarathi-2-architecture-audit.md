# Sarathi 2.0 — Phase A architecture audit and implementation plan

Date: 1 December 2026  
Status: **Phase A complete; implementation not started**

This document is the requested pre-implementation audit for the Sarathi 2.0 research engine and budget-planning expansion. It is based on the current repository and the existing production-readiness reports. No application code, dependency manifest, environment file, database, or deployment configuration was changed for this phase.

## Current architecture

Sarathi is a React 18 single-page application backed by an Express 5/Mongoose 9 monolith. `server/server.js:33-47` enables JSON/CORS and mounts authentication, places, itinerary, temples, chat, trips, saved trips, trip planner, day planner, recommendations, geocoding, and food routes. The frontend uses a mixture of `fetch` and Axios; the existing report records hard-coded backend origins in some pages, while `client/src/config.js:1-5` provides the intended environment-dependent API base.

The current user-facing research paths are separate:

| Feature | Current path | Verified behavior and limitation |
|---|---|---|
| General chatbot | `server/routes/chat.js:143-673` → `ConversationService`/`ContextService` → Groq, Google Places, Open-Meteo, Wikipedia-related helpers | Authenticated state machine handles trip, nearby, guide, and follow-up intents. General answers use Groq context prompts, but factual web research is not a shared orchestrated capability. |
| Temple Explorer | `server/routes/templeRoutes.js:17-36` → `templeController.js` | Google Places identifies entities; Wikipedia resolves articles; `templeDataService.js:9-157` asks Gemini for practical fields; Groq/Gemini temple chat is a separate path. Returned generated fields are not normalized into evidence records. |
| Wikipedia research | `server/services/wikipediaService.js:17-454` | Locality-aware candidate scoring, coordinate bonus, extract/image retrieval, and a process-local 24-hour cache. It is useful primary reference material but cannot establish current hours, fees, availability, or complete history by itself. |
| Trusted-source fallback | `server/services/sourceCascade.js:20-145` | Google Custom Search filters domains and fetches one of up to three pages before Groq synthesis. It is not mounted as a shared research service, uses an API scheduled for discontinuation on 1 January 2027, and URL/content safety is incomplete for a general web fetcher. |
| Manual Budget Trip Planner | `server/routes/tripPlanner.js:1-9` → `tripPlannerController.js:3-142` | Calls Google Places, then uses hard-coded hotel/transport/food rates and a 15% budget activity allocation. The endpoint is unauthenticated and labels the result “AI” even though no model is called. Prices are estimates without classification/source metadata. |
| Chat trip planner | `chat.js` → `ConversationService` → `TripPlannerService`/`BudgetService` | Deterministic state machine and Google Places itinerary foundation. `BudgetService.js:4-18` mixes fixed rates, budget-derived activities, and a transport fare that may be absent; it does not preserve evidence or distinguish live/published/estimated/unavailable costs. |
| Existing itinerary optimizer | `server/routes/itineraryRoutes.js:9` → `itineraryController.js` | Uses Google route data and preserves unreachable stops after prior fixes. It is separate from the manual budget planner and does not share a research/evidence contract. |

The existing production-readiness architecture report also identifies split localStorage/Mongo persistence, inconsistent API base URLs, unbounded or process-local provider caches, and missing centralized response validation. Those constraints remain relevant to this expansion.

## Proposed shared research engine

The engine should be a backend service with provider interfaces and a stable evidence model. Feature routes should call the orchestrator; they should not call Wikipedia, web search, Groq, or page fetchers directly.

```text
Authenticated feature route
  -> ResearchOrchestrator
       -> classify request + freshness/authority policy
       -> PrimaryKnowledgeAgent (Wikipedia + existing structured data)
       -> WebResearchAgent (replaceable search provider + safe extractor)
       -> quality gate and deduplication
       -> ValidationAgent (claim/evidence comparison)
       -> Groq synthesis with structured schema
  -> feature response with answer, evidence, uncertainty, and status
```

### Evidence contract

Every source item should be normalized to:

```text
{
  sourceId, title, url, publisher, domain, category,
  retrievedAt, excerpt, claims[], credibilityScore,
  freshness: "current" | "recent" | "historical" | "unknown"
}
```

Claims should carry `supportingSourceIds`, `claimType` (`historical`, `operational`, `estimate`, `route`, `price`, or `availability`), and a confidence/uncertainty state. A response must be allowed to contain `unknown` or `unavailable`; absence of evidence must never be converted to zero, false, or a fabricated number.

### Agent boundaries

1. **PrimaryKnowledgeAgent** wraps `wikipediaService` and structured Google Places/temple records. It returns candidate entities and source evidence, not prose.
2. **WebResearchAgent** calls one provider through an interface such as `search(query, policy)` and a separate safe `extract(url)` operation. It enforces allowed schemes, public DNS/IP resolution, response-size limits, content type, redirect limits, timeout, and source-domain policy before returning evidence.
3. **ValidationAgent** performs deterministic checks first: valid HTTPS URL, duplicate URL, source category, freshness requirement, claim-to-excerpt overlap, contradictory values, and minimum useful-result count. Groq is used only to compare/summarize bounded evidence; it does not decide that unsupported text is verified.
4. **ResearchOrchestrator** chooses the smallest provider set needed. It should use primary knowledge for stable history, web research for current or missing facts, and both for travel-critical or contradictory claims. It returns partial results with explicit provider failure metadata rather than failing open.

## Search-provider selection

The existing Google Custom Search path is unsuitable as the long-term default: Google’s official documentation says the JSON API is closed to new customers and is scheduled for discontinuation on 1 January 2027; existing customers have 100 free queries/day and then $5 per 1,000 queries until transition. [Google Custom Search documentation](https://developers.google.com/custom-search/v1/overview)

| Provider | Current evidence | Fit for Sarathi |
|---|---|---|
| Tavily | Official pricing lists 1,000 free credits/month, pay-as-you-go at $0.008/credit, and advanced search at 2 credits; official documentation lists 100 RPM development and 1,000 RPM production limits. [Pricing](https://www.tavily.com/pricing) [search modes](https://help.tavily.com/articles/6938147944-basic-vs-advanced-search-the-difference) [rate limits](https://help.tavily.com/articles/3240802908-rate-limits) | Best initial fit for an AI research interface because search and extraction are designed for agent workflows and source URLs/content are returned. Keep usage behind a server interface and enforce per-user/provider budgets. |
| Brave Search API | Official docs require a server-side subscription token and state that plans include $5 monthly free credits; the web-search endpoint returns ranked results and supports date ranges. [Quickstart](https://api-dashboard.search.brave.com/documentation/quickstart) [Web Search](https://api-dashboard.search.brave.com/documentation/services/web-search) | Good replaceable secondary provider and independent index. Pricing/plan selection must be confirmed during staging; do not hard-code a free-tier assumption. |
| SerpApi | Official pricing lists 250 free searches/month, then $25/month for 1,000 searches, with larger plans available. [Pricing](https://serpapi.com/pricing) | Useful if Google-style SERP fidelity is required, but more expensive and less directly oriented to evidence extraction. Not the first implementation choice. |
| Google Custom Search | Existing `sourceCascade.js` integration, but official discontinuation notice applies. | Retain only as a temporary compatibility adapter if the account is already eligible; do not build new coupling around it. |

**Recommendation:** implement `WebSearchProvider` with Tavily as the first configured provider, keep a Brave adapter behind the same interface, and preserve the existing Google adapter only for migration/transition. The code must fail safely when no provider key is configured. No paid provider should be enabled by default; production activation requires explicit environment configuration and budget limits.

## Budget-planning design

Replace the two current cost paths with one deterministic `BudgetCalculationService`. The input should use explicit units:

```text
travellers, nights, rooms, transport legs, activity items,
food days, local-transport allowance, taxes/fees, emergency reserve,
currency, and per-item price classification/source evidence
```

Each expense item must preserve `amount`, `currency`, `unit`, `quantity`, `classification` (`live`, `published`, `estimated`, `unavailable`), `sourceIds`, and `retrievedAt`. Shared costs (rooms, vehicle, one-way fare) and per-person costs must be calculated separately, then aggregated once. Missing values stay unavailable; they are not treated as zero.

The budget planner should return:

- requested budget and currency;
- group total, per-person total, and remaining/shortfall;
- category totals and each contributing expense;
- day-wise itinerary with selected Place IDs preserved;
- source/evidence status and unresolved assumptions;
- alternatives with explicit trade-offs when the budget is exceeded.

The existing `TripPlannerService` remains the compatibility adapter for chat responses until the new service is proven. Its current response shape (`type`, `budget`, `data`, `route`) must remain available while adding optional `evidence`, `priceStatus`, and `assumptions` fields.

## API and compatibility plan

Preserve existing endpoints and response fields. Add additive endpoints only after the service contract is tested:

| Endpoint | Purpose | Auth |
|---|---|---|
| `POST /api/research` | General research question with evidence and freshness policy | required |
| `POST /api/temples/research` | Temple history/ritual/current-visit research using selected Place ID | required |
| `POST /api/trip-planner/research` | Research-backed options and evidence before deterministic calculation | required |
| `POST /api/trip-planner/plan` | Deterministic budget calculation plus itinerary/alternatives | required |

Existing `POST /api/chat`, `POST /api/temples/chat`, `POST /api/trip-planner/generate`, and trip persistence routes remain compatibility surfaces. New routes must use the existing JWT middleware and derive ownership from `req.user.id`; no client-submitted user ID is trusted. The unauthenticated current trip-planner route should either remain a legacy compatibility route with strict abuse limits or be explicitly migrated behind authentication in a separately approved breaking-change decision.

## Security and reliability requirements

- Treat user text, Wikipedia text, search snippets, and extracted HTML as untrusted evidence. Delimit it from system instructions and never execute model-produced URLs, code, or tool calls.
- Permit only `https`; block localhost, loopback, link-local, private, multicast, and reserved IP ranges after DNS resolution; cap redirects and response bytes.
- Use a global research deadline, bounded parallelism, one retry only for transient provider failures, and per-user/IP/provider request budgets. Do not retry auth, invalid-request, or quota failures blindly.
- Deduplicate by canonical URL and claim hash; cache bounded evidence by query/entity/freshness policy with TTL and no sensitive user text in keys or logs.
- Normalize provider errors into stable `code`, `message`, `retryable`, and `partial` fields. Never return provider keys, raw HTML, prompts, or internal traces.
- Validate all model outputs with discriminated schemas before frontend rendering. Unknown response types render a safe fallback.
- Keep existing A01 Google identity verification, JWT/session protections, chat ownership, and trip ownership unchanged.

## Files expected to change after approval

Phase A documentation only changed this file. The implementation should be staged in small batches:

1. `server/services/research/` — contracts, source model, URL safety, quality evaluator, primary agent, web provider adapter, extractor, orchestrator, and synthesis validator.
2. `server/services/budget/` — normalized expense model and deterministic calculator, with unit tests first.
3. `server/routes/research.js` and `server/controllers/researchController.js` — additive authenticated API.
4. `server/routes/chat.js`, `server/services/ContextService.js`, and `server/controllers/templeController.js` — thin integration adapters after the new service passes mocked tests.
5. `server/controllers/tripPlannerController.js`, `server/services/TripPlannerService.js`, and `server/routes/tripPlanner.js` — preserve legacy fields while adding evidence/status and authenticated planning.
6. `client/src/components/ChatPanel/*`, `client/src/pages/TempleExplorer.jsx`, temple detail tabs, and `client/src/pages/TripPlanner.jsx` — render evidence, uncertainty, research status, and budget breakdowns without exposing internal agent logs.
7. `.env.example` — names only, after provider selection is approved.
8. `server/tests/research/*.test.js` and `server/tests/budget/*.test.js` — mocked provider, schema, security, and regression suites.

No new runtime dependency is required for the first implementation: existing Axios, Groq SDK, Mongoose, and provider clients are sufficient. If HTML extraction proves too fragile, evaluate a maintained parser only after measuring the need; do not add it speculatively.

## Dependency-aware implementation order

### Phase B — Contracts and deterministic foundations

Define evidence, claim, provider-result, error, research-response, and expense schemas. Extract the budget calculator from fixed controller arithmetic. Add mocked tests for arithmetic, units, missing prices, and response validation. No external provider calls are needed.

### Phase C — Research agents and orchestrator

Wrap Wikipedia and structured data first. Add URL-safe extraction and the selected web-provider adapter. Add quality gates, deduplication, bounded concurrency, cache TTLs, and provider failure behavior. Test all provider failure, contradiction, malformed URL, prompt-injection, timeout, and empty-result cases with mocks.

### Phase D — Chat and Temple integration

Route only research-required intents through the orchestrator; retain deterministic trip and nearby flows. Add source links and uncertainty to additive response fields. Validate temple identity by Place ID/locality before attaching research. Add follow-up, multilingual, and no-source regression tests.

### Phase E — Budget Trip Planner integration

Run research and route/Places calls in bounded parallelism, then calculate totals deterministically. Preserve selected destinations, surface estimates and unavailable costs, and return alternatives instead of silently dropping activities. Add plan-change recalculation tests and persistence compatibility tests.

### Phase F — Frontend and release verification

Render structured answers, evidence, source freshness, partial-result states, expense classifications, totals, alternatives, and assumptions. Run backend tests, frontend tests/build, mocked integration tests, and isolated browser checks. Staging must verify provider credentials, quota limits, Google Places identity, Mongo persistence, cross-user ownership, and rollback.

## Acceptance gates before implementation is considered complete

- No unsupported definitive operational fact, price, rating, availability, or timing in the reviewed fixture set.
- Every displayed citation has a valid HTTPS URL and a stored retrieval timestamp.
- Primary/web provider failure returns partial evidence or an explicit unavailable state; it never fabricates.
- Prompt-injection fixtures in user text and retrieved pages cannot change system policy or cause unsafe fetches.
- Budget group/per-person totals, nights, rooms, shared transport, taxes, and reserve reconcile in deterministic tests.
- Existing chat, Google/password login, trip ownership, saved trips, and legacy response fields remain regression-green.
- Provider call count, latency, bytes, and token/cost budgets are bounded and observable without logging user secrets or raw content.
- Staging proves real OAuth, isolated Mongo indexes, two-user ownership, provider timeout/quota handling, and rollback procedure before any production rollout.

## Decision requested before coding

Approve the Phase B contract-first implementation and the Tavily-first/Brave-compatible provider strategy, or choose a different web provider. No application implementation has begun in this phase.
