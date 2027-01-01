# Sarathi 2.0 implementation progress

Updated 2026-12-28. Local work only until release gates pass.

## Checkpoints

- `a736519` pricing baseline and `01abd8e` chatbot implementation are local commits ahead of `origin/main` (`cf94a1e` at last fetch).
- Previous verified baseline was 128 backend and 38 frontend tests. Re-run at the next milestone because other feature branches have changed files since.
- Temporary browser test harness is `server/scripts/browserQA.js`. It uses a temporary loopback MongoDB and local Chrome. Its completed fixture run confirmed disposable registration, login, response cancellation propagating to a provider fixture, no partial history save, retry, copy, Hindi/Telugu context retention, editing, regeneration, feedback, archive ownership, trip save/edit/delete, profile update, password recovery, and 96 layout checks across eight widths. No browser page errors or layout overflows were reported. Temple Details attempted an external Google Maps lookup without a local key and showed its fallback. See `browser/before/results.json` and screenshots. These are local fixture and browser results, not live provider results.
- The harness creates screenshots and machine-readable results under `docs/product-audit/browser/before`. These are local evidence until reviewed. It uses a fixture provider for normal runs. Live provider runs require `--live` and only read the local Groq key, never the production database.

## Next actions

1. Review the captured screenshots and verify remaining browser flows, including Google Sign-In with an authorized disposable identity.
2. Finish independent research verification, budget discovery, itinerary constraints, and discovery changes already in the working tree. Run focused tests for each.
3. Build the 200-case evaluation with clearly labeled synthetic and provider evidence. Check product claims and security.
4. Run full backend/frontend/build gates, review intended diff and secrets. Push only if release gates pass.

## Release blockers and dependencies

- No authorized live train, bus, flight, or hotel quote partner is configured. Trip budget completeness cannot be claimed.
- Google Sign-In requires an externally authorized identity to verify end to end. Local browser QA currently tests password signup, login, recovery, and ownership.
- Do not stage unrelated tracked `server/node_modules` changes, untracked personal files, or `.env`.

## Latest verification

- Backend full suite passed 133 tests. Frontend full suite passed 38 tests. The production build compiled successfully with a 161.62 kB gzipped main JavaScript bundle and 35.27 kB CSS bundle. This build used a same-origin API override solely for isolated browser QA.
- Live Groq through the isolated browser returned persisted English, Hindi and Telugu packing answers. The Telugu answer included a waterproof jacket, backpack protection, and quick-drying clothing. The plain sandbox blocked Groq networking, and the approved network run passed. See `browser/provider/results.json` for response excerpts and elapsed times. Browser response body inspection of the streamed endpoint remains unverified because Chrome DevTools did not retain its body. Separate `checkChatStream.js --live` previously observed three provider deltas with a consistent final answer.
- The registration harness uses an in-memory OTP mail sink, so it does not verify the production Brevo configuration. It also does not test Google Sign-In with a real identity.
- Current release decision is **NO-GO**. Full feature accuracy, pricing partner coverage, Google Sign-In, source correctness, security, and production configuration gates remain incomplete. No push or deployment has occurred.

## P0 browser verification

- Chat reset and resume reject stale revisions. The active archive is hidden and protected from deletion. Model context now includes selected attraction names. All 67 focused server tests passed.
- The existing Chrome harness now observes the actual browser reader. Live synthetic Groq results matched the final answer and stored turn ID for English (3 fragments, 738 ms), Hindi (3, 687 ms) and Telugu (4, 924 ms). This supersedes the earlier missing-body limitation. These timings cover the browser action and session read, not provider-only latency.
- Repeated fixture run passed all 96 size checks and the stale-switch tests. Browser signup/recovery uses test mail. Real Google OAuth remains pending because GOOGLE_CLIENT_ID and REACT_APP_GOOGLE_CLIENT_ID are missing locally. Next phase covers evidence routing and pricing scopes. See SARATHI-2-TRACKER.md.

- The npm runtime audits found two high severity client findings through Firestore and no server findings. Updated Firestore to 4.21.0. Repeated client audit reports zero. Firestore now declares Node 24.12 or later. Verify the deployment build runtime before release. Local runtime was Node 22.22.2.

## P1 evidence verification

Removed the unused LLM synthesis round trip and the unverified temple fallback. Main chat asks for a specific site and town when identity is unclear. Temple Guide and profile use source passage checks and Place ID lookup. The history panel includes a sourced timeline, translated category labels and optional browser narration of original passages. Translation of the passages themselves and real device voice support remain unverified.

All 27 focused research and temple tests passed. The manual public lookup in scripts/checkHeritage.js returned the Madurai district architecture source (1,279 ms), Hampi district deity source (918 ms), no Hampi claim for Madurai (876 ms), and only supplementary Wikipedia evidence for Thanjavur (1,024 ms). An earlier false conflict over the name Virupaksha was corrected using the source's explicit relationship. No claim of general accuracy. Google Place ID end-to-end verification awaits access.

## P1 budget and quote integrity

The comparison API and Budget Explorer now handle destination-first and budget-first searches, date shifts, mode and stay comparisons, rooms, personal expenses and partial results. Chat retains interests and selected places. Day planning sends only relevant inputs to the same pricing service. Quote display now includes provider fees and expires stale totals. Eleven focused budget and pricing tests passed. No inventory adapters are authorized. Zero live booking quotes were tested. The eight-origin suggestions are editorial. They establish no affordability or availability.

## P1 itinerary and discovery

Added separate arrival and return durations, check-in/out, accessibility, stop ordering, single-day replanning, per-account local draft keys and authenticated resume and update. The old browser-wide key stays untouched and is never imported across accounts. Confirmed trip edits retain the trip name. Twelve discovery and itinerary checks and fifteen scheduling and persistence checks passed in overlapping suites. Added city search independent of GPS, a review-count explanation, official district guide links, saved recommendation persistence and a filter against mislabeled travel businesses. Live Maps quality remains unverified. Next step is authenticated browser coverage of the new controls.

## P2 browser and evaluation milestone

The extended harness verified draft resume, reordering, city travel allowances, mobile budget suggestions and a missing-price result. A lazy chunk failed on Explore in this run. The route is now loaded with the dashboard and route errors have a recovery screen. Rebuild and rerun before release. The first 240-case offline benchmark passed its service expectations. The paired subset tests generated document fixtures and does not measure live-provider correctness.

## P2 privacy and corrections

Implemented allowlisted issue categories and reasons, optional public historical document references, 90-day TTL indexes, an operator review CLI, aggregate outcome counters and opt-in device return counts. No submitted chat, note, raw location or user ID belongs to a report. Current counters measure events rather than unique people. Four focused security and reporting tests passed. The previous implementation checkpoint is 7b1d32b.

## P2 verification

The Explore recovery change passed the repeated 104 layout checks across 8 widths, with no page errors. Authenticated feedback, reordering, rescheduling, draft and confirmed trip changes, ownership and recovery passed in the existing browser harness. Milestone suites passed 144 backend and 38 frontend tests. Live Google, routing, real mail and booking suppliers remain unverified.

## Production repair in progress

The deployed dashboard rendered the raw travelGuide key and failed to name the current city. Its browser reported Google Maps JavaScript InvalidKey. A controlled request to the Render reverse-geocoding endpoint returned provider status REQUEST_DENIED. These external configuration failures block verified location, nearby recommendations and live route quality.

Local changes introduce a shared GPS and manual-city context for Dashboard and Explore, use the backend reverse-geocoder, show explicit permission and provider errors, avoid treating a selected city as current GPS in nearby chat, restore six prominent EN/TE/HI translation keys and add locale parity testing. Dashboard chat reserves desktop content space. Full application-wide translation and live provider verification remain open. No production push for this batch until the stated gates pass.

Day Planner accepts an explicitly entered city when GPS is unavailable. Temple Explorer reuses confirmed coordinates and no longer prompts for location on page load. The city search API now reports provider denial as an upstream failure instead of an unknown city, and tests distinguish it from a genuine zero-result response. The frontend built successfully with reduced source-map memory. The latest browser harness could not start its local MongoDB process with about 0.24 GB free disk space. Retest after storage is available. The user's shared browser still showed a personal account when inspected, so no production write testing has occurred for this batch.

The current local checkpoint passed 149 backend tests, 39 frontend tests including language-key parity, and a final production build with source maps disabled. The backend tests include provider-denial and genuine empty-city cases. App-wide translation and real provider checks remain incomplete. Keep this checkpoint local until authenticated disposable-account tests, Maps configuration and browser evidence pass.

## Chat workspace and itinerary continuation

The user authorized deploying verified fixes for personal review. The previous location release reached main at `2dcaded`. A live request using public Visakhapatnam coordinates returned reverse geocoding OK and 12 recommendations. Render readiness reported a connected database. Browser permission and device location require separate verification.

An itinerary acceptance now resolves against the thread's active trip or a specific stored recommendation. Older threads can recover a single explicit recommendation from the previous reply. The four-day Araku Valley regression passed in English, Hindi and Telugu. The route test returns four labelled days during a Places outage with an explicit unavailable schedule and without verified prices. Local visit scheduling uses the shared journey duration lookup, and unconfirmed journey times remain visible. Relative day changes retain the other trip constraints.

The expandable desktop chat includes a history sidebar and independently scrolling messages. The authenticated loopback browser harness verified compact, expanded and mobile layouts and existing conversation controls. Final verification passed 155 backend tests, 41 frontend tests, a production build with source maps disabled and 104 responsive browser checks. The 240-case offline benchmark passed, including 64 paired evidence checks. These are fixture results. A 200-conversation live evaluation, provider inventory coverage and a public launch decision remain open.
