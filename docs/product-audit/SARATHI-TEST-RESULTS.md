# Sarathi test results

**2026-12-28 local execution:** Server `node --test tests/*.test.js` passed 81/81 after the itinerary, research, route-budget, photo-proxy and chat-intent changes. Client `CI=true npm test -- --watch=false --runInBand` passed 7 suites and 29/29 tests. `CI=true npm run build` compiled successfully after the origin, budget and saved-trip UI changes. `git diff --check` and selected `node --check` commands returned no syntax or whitespace errors.

**Covered locally:** tourist/place classification, mixed-currency arithmetic, room-night and vehicle/round-trip calculations, route-distance allowance, photo URL key omission and invalid reference rejection, multi-day schedule constraints and unscheduled stops, temple identity, bounded research searches, authentication and rate-limit units. Tests use synthetic and mocked provider data.

**Not yet covered:** paid live-provider responses, authenticated browser flows, database save/reopen/edit/delete, same-name temples against live research sources, staging quotas, deployment configuration, rollback and mobile/accessibility review. No factual accuracy percentage or performance claim is inferred from these unit tests.
