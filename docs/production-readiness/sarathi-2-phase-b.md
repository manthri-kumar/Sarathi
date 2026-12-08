# Sarathi 2.0 — Phase B implementation record

Date: 1 December 2026  
Status: **Complete locally; no external providers called**

## Changes

- Added `server/services/research/contracts.js` with HTTPS source normalization, stable source IDs, claim normalization, provider errors, response schema versioning, deduplication, and deterministic source-backed quality checks.
- Added `server/services/budget/BudgetCalculationService.js` with explicit expense units, price classifications, source IDs, retrieval timestamps, unavailable-value tracking, group/per-person totals, category totals, and budget status.
- Updated `server/services/BudgetService.js` to delegate its legacy calculation through the new deterministic foundation while preserving its existing export shape and numeric behavior.
- Added `server/tests/researchContracts.test.js` and `server/tests/budgetCalculation.test.js`.

## Compatibility

The existing `Budget.calcCosts()` and `Budget.isExceeded()` contract remains unchanged for `TripPlannerService` and the chat state machine. No route, frontend response, authentication, ownership, provider credential, or database schema was changed.

## Verification

Run with:

```text
node --test server/tests/researchContracts.test.js server/tests/budgetCalculation.test.js
```

The focused Phase B tests passed: **6/6**. The complete existing server suite then passed: **34/34**. The tests cover HTTPS-only source handling, fragment removal, claim/source validation, duplicate sources, unavailable prices, deterministic arithmetic, price classification defaults, and legacy budget compatibility. New files also passed `node --check`. Live search, MongoDB, Groq, Gemini, Google Places, and staging behavior remain untested by design.

## Remaining Phase B work

The contract layer is intentionally dependency-free and does not yet call providers or expose routes. Phase C must add the provider interface, safe URL extraction, provider budgets, orchestration, and mocked failure tests before any chatbot or Temple Explorer integration.
