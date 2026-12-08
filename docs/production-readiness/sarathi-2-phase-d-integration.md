# Sarathi 2.0 — Phase D/E integration record

Date: 1 December 2026  
Status: **Additive integration complete locally; staging still required**

## Implemented

- Added authenticated `POST /api/research` for general evidence-backed questions.
- Added authenticated `POST /api/temples/research` using the selected temple name/address as research context.
- Added authenticated `POST /api/trip-planner/research` for destination and route research.
- Added authenticated `POST /api/trip-planner/plan` for deterministic expense aggregation and budget status.
- Updated general chat guide handling to attempt research for history, timings, fees, festivals, transport, and related factual questions. The existing guide service remains the fallback.
- Updated Temple chat to attempt the shared research service first and return additive `research.status`, `research.sources`, and `research.missing` fields while preserving `reply`.
- Updated Trip Planner to request destination research when a session token exists and display returned source links without blocking the legacy trip-generation result.
- Updated ChatPanel to use the existing environment-aware `API_URL` in development rather than forcing the deployed backend origin.

## Compatibility and security

Existing route names and legacy response fields remain unchanged. New endpoints use `authMiddleware`; ownership is derived from the verified JWT. Provider keys remain server-side. Research failures are caught and fall back to the previous chat/temple behavior or leave the planner result available. No production data, database migration, secret, or deployment was changed.

## Verification

- Complete backend suite: **43/43 passed**.
- Frontend route suite: **12/12 passed**.
- Production frontend build: **passed** with `GENERATE_SOURCEMAP=false` and `NODE_OPTIONS=--max-old-space-size=4096`.
- Changed server files passed `node --check`.
- No live Tavily, Brave, Google, Wikipedia, Groq, Gemini, MongoDB, or staging call was made.

## Remaining risks and staging checks

- Temple chat remains an existing unauthenticated route; the new `/api/temples/research` endpoint is authenticated, but a separate product/security decision is required before changing legacy temple-chat access.
- Research synthesis still depends on the configured Groq provider and has not been evaluated against real model output, multilingual answers, quota errors, or adversarial retrieved content.
- Staging must verify real provider response schemas, source freshness, citation correctness, DNS/egress controls, request budgets, Google Place identity, and the browser presentation of source links and partial states.
