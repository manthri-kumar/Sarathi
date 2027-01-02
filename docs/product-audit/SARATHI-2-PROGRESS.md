# Sarathi 2.0 implementation progress

## Progressive dashboard discovery

The old recommendation route charged each request against three requests per account per 15 minutes and ten service-wide per day before deduplication. It issued 19 Google searches per admitted request, and initial cards waited for the entire batch. The old implementation turned provider failures into 503 responses. An HTTP 429 shown by that implementation points to the application request limits. The exact exhausted production counter requires authenticated network or Render log evidence.

The route now separates its HTTP guard from new provider work, coalesces overlapping searches and streams valid cards from the first search. A search makes at most five Google calls. Outer searches sample the area, and the 150 km boundary still applies to every card. The daily search allocation allows at most 150 requests for this flow per fixed UTC day. With Google content caching restricted, requests are shared while in flight. Only cooldown metadata survives a page refresh. Provider quota responses stop expansion, and the dashboard keeps arrived cards. The Visakhapatnam district guide supplies individually sourced city cards during failure, without ratings, photos or GPS distances.

The public Explore endpoint returned 19 provider-backed Visakhapatnam results. That does not establish that the authenticated dashboard rendered cards. Production browser and Render log verification remain open.

## UI refinements and verified Google profile identity

The curated “Places in India” collection now uses the same compact carousel treatment as nearby recommendations: previous/next controls and a top-right View all action, with touch scrolling on narrow screens and no duplicated bottom control. Explore now keeps the detected/selected city in a compact header and only expands the city form when the user chooses Change location. The visible provider-selection note was removed from Dashboard and Explore while internal partial-result and attribution handling remains intact.

Google identity pictures are accepted only from verified HTTPS `googleusercontent.com` URLs. They are persisted on the User record during Google sign-in/linking, returned by the authenticated profile endpoints, and rendered through a shared Avatar component with an initial fallback. Password profile updates cannot set arbitrary image URLs. Focused identity/profile tests passed.

The authenticated loopback browser harness completed 144 responsive layout checks across 320–1920 px with no page errors, overflow or panel-bound issues, including dashboard carousel, compact Explore location editing, GPS, provider failure, chat, profile, saved trips and multilingual headings. The Explore outage assertion was updated to expand the intentionally collapsed city form before entering a failure fixture. This remains local fixture evidence; real Google OAuth and live provider inventory are not established. Public launch remains **NO-GO** while pricing, provider quota and factual-accuracy gates remain unresolved.

## Production-quality UI redesign

The Explore workspace now has a dynamic translated `Explore <city>` heading, compact description, eight provider-aware category filters (Places, Temples, Beaches, Parks, Restaurants, Food, Hotels and an explicit unavailable Hidden gems state), verified-result sorting, bounded client-side Load more, card category labels and shared save/detail actions. Search categories use the existing validated Places provider; unsupported classifications are disclosed rather than filled with invented cards. Destination and profile loading now use reusable skeletons, including card grids and avatar/text placeholders, while existing content remains available during refreshes. My Trips no longer renders a large “Loading…” panel.

Profile keeps the verified Google Avatar component in the overview and navigation, only shows verification when the account supplies that flag, and adds compact account-data/preference summaries without fabricated membership, billing or Pro claims. Saved now has functional All/Drafts/Ready filters, recent/name sorting and a New Trip Plan action while retaining the existing account-scoped saved service and delete behavior. Itinerary’s existing timeline-shaped loading and travel-time/pricing protections were preserved.

Milestone verification: focused frontend 24/24, full frontend 45/45, backend 164/164, production build compiled, and the authenticated loopback browser harness passed 144 responsive checks at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 px with no page errors or overflow. The browser run uses disposable local accounts and provider fixtures; it does not prove live Google OAuth, live Places quota, booking inventory or factual accuracy. Public launch remains **NO-GO** until those release gates are independently verified.

## Explore card correction

The previous Explore pass incorrectly reused the full-image dashboard `PhotoCards` layout. Explore now renders a dedicated `ExplorePlaceCard`: a 2:1 landscape image, compact category badge, separate `#111b29` information panel, two-line title clamp, locality/distance line, rating/review row, single-line Explore action and bookmark control. Missing images use a neutral placeholder; photo attribution remains available through provider-backed details/credits. Dashboard Recommended Places and Places in India continue using their existing components.

Default attraction classification now rejects junctions, road/infrastructure labels, travel agencies, shopping establishments, education facilities and water-fountain false positives in addition to the existing provider-type checks. Regression cases cover Autonagar Junction, Gayathri Vidya Parishad and NTR Water Fountain. No result is fabricated to fill the grid.

Correction evidence: focused classification 4/4 and frontend 16/16 passed; full frontend 45/45 and backend 164/164 passed; production build compiled; authenticated disposable browser QA passed 144 responsive checks with no console or overflow errors. The browser artifact was built with a same-origin API override solely for local fixture verification. Live provider inventory and screenshot evidence from production remain external limitations.

The visual screenshot review also corrected the mobile location-header alignment so Change location occupies its own right-aligned row instead of competing with the wrapped description. The 375 px Explore screenshot was reviewed after this fix; the landscape card remains readable with a single-line action.

## Itinerary structural correction

The Itinerary page now uses a dedicated two-row planning form: origin/destination, dates and travellers on row one; exact INR budget, transport, pace and a compact Generate AI Itinerary action on row two. Discovery remains a separate, low-emphasis Find suggestions action. The main workspace is a responsive 65/35 desktop split with a three-column dedicated landscape destination-card grid and a narrower Your Itinerary panel. Initial load uses four verified destination-catalog entries (with source-backed images and no invented ratings, prices or durations), while provider search results replace them after a destination search. Existing add/remove/reorder, replacement, travel-time scheduler, pricing validation, draft persistence and account ownership paths were preserved.

The right panel retains journey/stay/accessibility settings, traveler summary, compact empty guidance, connected day timeline, Suggest Visit Order and Save Draft controls. Mobile stacks the form, destination cards and itinerary panel; 375 px and 1280 px screenshots were reviewed from the authenticated disposable browser harness. Final evidence: full frontend 45/45, backend 164/164, production build compiled, and browser QA 144/144 responsive checks with no page errors or overflow. Live route/provider and booking accuracy remain external release gates.

## Recommended Places remount regression fix

The production dashboard showed a retry gate after location detection because `RecommendedPlaces` timestamped a request before it completed and rejected every remount for five minutes. This affected React Strict Mode, returning from Explore, and ordinary dashboard navigation. The flow now shares in-flight requests, keeps a per-account in-memory cache for five minutes, reuses valid cards on remount, refreshes stale results in the background, retries transient 429/5xx responses with bounded backoff, and keeps prior cards visible during refresh. The normal path no longer displays “already requested” or requires a manual retry. Provider errors still render a compact recovery state and no places are fabricated.

Focused recommendation tests, frontend suite (44 tests), backend suite (162 tests), and production build passed. Live Render `/api/places` smoke returned 16 real Hyderabad attractions within 22.3 km; browser production-card verification remains pending until this commit deploys. Public launch remains NO-GO while provider and pricing gates remain unresolved.

Deployed 2027-01-02 in commit `0910147`. Vercel deployment `dpl_FCY2i5EDsAU7SLhiEwzkhnKuCKKY` is READY on `sarathi-xi.vercel.app`; the deployed bundle contains the bounded retry and shared in-flight request code. Render `/ready` remains HTTP 200 with the database connected. A real authenticated production-card screenshot is still blocked because the available browser session is personal and the browser automation surface failed to initialize; no personal data was modified.

## Dashboard and chatbot reliability follow-up

Working from checkpoint `0980c34`. Removed the dashboard Discover Places panel, tightened shared content spacing, and moved long catalog attribution lines into an accessible photo-credit control. Replaced weak Kashmir, Kerala, Taj Mahal, Munnar, Darjeeling and Andaman assets with destination-verified Wikimedia Commons photos and retained author/license metadata. Nearby recommendations now avoid repeated automatic requests during an app session, expose authentication/rate-limit/provider states, and use the existing city search endpoint when GPS is unavailable. The backend still enforces provider IDs, exact distance validation, category filtering and the 150 km search geometry.

Chat keeps only copy, regenerate, thumbs up and thumbs down response actions. Empty-state actions are translated in English, Hindi and Telugu, and contextual follow-ups are capped at four above the composer. The itinerary route now recognizes “where is Day 1” and reuses the accepted itinerary without repeating the duration question. The final gates passed 162 backend tests, 43 frontend tests, and a fresh production build. The isolated browser run passed 144 layout checks with no console or overflow errors, including authenticated GPS, provider-failure and category fixtures. Live Google Places inventory and paid booking quote coverage remain external limitations. Public launch remains NO-GO.

Updated 2026-12-28. Local changes remain uncommitted pending review.

## Dashboard and Explore restoration

Starting checkpoint `00ff377`. The dashboard now places the curated India collection after nearby recommendations and before Discover Places. The greeting has no permanent city input. The catalog keeps 18 destination photographs and three culinary photographs with their Wikimedia Commons author, license and original file links. Photography is resized for display. Curated cards include a source guide, map and account save. They have no popularity score.

Explore starts with Places and requests the active category from the confirmed GPS or selected city. Tab or location changes cancel older requests. The server validates category, place types and distance and deduplicates provider IDs. Places, Restaurants and Hotels use the existing Google Places provider. Food uses a source reviewed collection for Hyderabad and Visakhapatnam. Additional cities show an availability message. No live hotel booking price is shown. Screenshots with dining and hotel fixtures verify presentation and category switching only.

Release checks passed with 160 backend tests, 41 frontend tests, a fresh production build and 144 responsive browser checks. Screenshot comparison and review sheets are in the isolated QA directory. The disposable browser verified curated saves, GPS, tab isolation and a manual-city provider failure. The authenticated recommendation area remains separate from the Explore search scope. Public launch remains NO-GO while live pricing and broader factual verification are open.

## Premium interface milestone

Starting checkpoint `a0e6b95`. The existing browser evidence showed tall dashboard actions, mixed surface colors, dense chat bubbles and clipped mobile temple search. The interface now uses shared navy, charcoal, forest green and emerald tokens. The changes cover dashboard, discovery, planners, chat, temple views, trip library, profile and notifications. The approved authentication layout remains in place. Common field labels, headings and selected chat controls now use English, Telugu and Hindi resources. App-wide translation, the full temple content review, and populated live-provider visual coverage remain open.

Desktop and mobile comparison sheets cover authentication, discovery, planning, trip library, profile and chat. The second visual pass corrected wrapped action titles beside compact chat, a clipped temple search button and the Day Planner form spacing. Temple Details screenshots show the provider error state. The browser harness uses an isolated database and does not establish live provider availability, factual accuracy or booking coverage.

The first verified UI release, `00ff377`, reached the Vercel production alias. The 320 px screenshot exposed clipping in the notifications panel despite a passing document overflow check. The follow-up positions that panel within the mobile viewport and measures its own bounds. The locale check uses translated headings and the document language on Budget Planner, Temple Discovery and Saved Trips. It does not establish complete translation coverage.

Updated 2026-12-28. `d23a71e` is deployed; later work is local until verified and pushed.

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

## 150 km discovery phase

## Profile / Account Settings visual correction

Rebuilt `client/src/pages/Profile.jsx` and `client/src/pages/profile.css` to match the approved Account Settings reference: breadcrumb and functional tabs, compact two-column overview and activity cards, shared Google-aware Avatar, aligned Personal Details and Travel Profile cards, real profile editing/logout, user-ID copy, browser return-visit toggle, and a supported Data & Privacy sign-out action. New labels are present in English, Telugu and Hindi. Unsupported billing, connected-app, AI-query, membership and destructive deletion controls were intentionally omitted rather than fabricated. Frontend tests passed 45/45 and the production build compiled. The local browser harness completed registration but could not complete its login journey in this run, so profile screenshots remain a fixture/browser-harness follow-up rather than live production evidence.

The dashboard recommendation endpoint now uses nineteen overlapping provider-compliant 50 km Nearby Search circles to cover the requested 150 km disk. It deduplicates by Place ID, applies the existing tourist-service classifier and measures every returned location against the exact requested coordinates. It requires authentication; three endpoint requests per 15-minute account and ten endpoint requests per day globally bound provider consumption. Concurrent requests for the same coordinates share one in-flight search, but Places content is not cached after completion under Google's content handling rules. Charged extra result pages are not requested. The response discloses partial provider failures and whether more provider results exist; the dashboard translates these states into English, Telugu and Hindi. Focused geometric, distance, classification and partial-failure tests passed. **Live Maps response and cost/latency measurement remain pending** because no local Google Places key is configured. This is a provider-ranked sample of attractions, not an exhaustive census of all places within 150 km. The 19-call fanout and ten-search daily ceiling should be reviewed against the Google Cloud quota and billing alert before sustained traffic.

Added `skills/sarathi-development/SKILL.md` as a repository-local reusable product and engineering guide. It does not grant deployment or paid-provider authorization. The requested full-page premium redesign, application-wide language review, 200 live conversations, independent temple fact review, verified journey times, booking inventory, authenticated production E2E and exact Render revision remain open. Keep public launch at **NO-GO**.

Responsive browser screenshots exposed two weak empty/error states: Explore without GPS and a Temple Details provider failure. Explore now has a keyboard-accessible GPS action in a restrained emerald panel; Temple Details uses a themed error card and translated reason/action in all three languages. This is a targeted UI correction, **not** completion of the requested full-page premium redesign.

Final local gate for this phase: 159/159 backend tests, 41/41 frontend tests, optimized production build compiled, and the disposable two-account browser harness passed 104 layout checks at eight widths with no reported page errors. Browser screenshots are under the isolated D: QA folder `browser-evidence-final`; they are local fixture evidence and do not prove live Google Places coverage. The repository skill's frontmatter was reviewed manually; the bundled Python validator could not start because PyYAML is absent. The source file was also installed to the Codex user skills directory without overwriting an existing skill.
